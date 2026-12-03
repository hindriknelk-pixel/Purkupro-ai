import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { liveChannel, sb } from "./lib/supabase";
import { translator, type TFn } from "./lib/i18n";
import type { Lang } from "./lib/strings";
import type { Company, Entry, Issue, Machine, Profile, Site } from "./lib/types";

// ---------- small offline cache + outbox ----------
const read = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem("pp:" + k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem("pp:" + k, JSON.stringify(v));
  } catch {
    /* storage full or blocked */
  }
};
export const cache = { read, write };

type Ref = { company: Company | null; people: Profile[]; sites: Site[]; machines: Machine[]; issues: Issue[] };
type Ctx = Ref & {
  session: Session | null;
  ready: boolean;
  me: Profile | null;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TFn;
  online: boolean;
  toast: (s: string) => void;
  reload: () => Promise<void>;
  person: (id: string | null) => Profile | undefined;
  site: (id: string | null) => Site | undefined;
  machine: (id: string | null) => Machine | undefined;
  outbox: Entry[];
  /** Why the last queued day could not be sent (shown in the banner). */
  outboxErr: string;
  /** Try sending queued days now. */
  flush: () => void;
  saveEntry: (e: Entry) => Promise<"saved" | "queued">;
};
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Profile | null>(() => read("me", null));
  const [ref, setRef] = useState<Ref>(() => read("ref", { company: null, people: [], sites: [], machines: [], issues: [] }));
  const [lang, setLangState] = useState<Lang>(() => read("lang", "fi"));
  const [online, setOnline] = useState(navigator.onLine);
  const [msg, setMsg] = useState("");
  const [outbox, setOutbox] = useState<Entry[]>(() => read("outbox", []));
  const [outboxErr, setOutboxErr] = useState("");
  const [flushTick, setFlushTick] = useState(0);
  const t = useMemo(() => translator(lang), [lang]);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    const on = () => setOnline(true), off = () => setOnline(false);
    addEventListener("online", on);
    addEventListener("offline", off);
    return () => {
      data.subscription.unsubscribe();
      removeEventListener("online", on);
      removeEventListener("offline", off);
    };
  }, []);

  const reload = useCallback(async () => {
    if (!session) return;
    const { data: p } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    setMe(p);
    write("me", p);
    if (!p) return;
    if (!read("langSet", false)) setLangState(p.lang);
    const [c, people, sites, machines, issues, carUsers] = await Promise.all([
      sb.from("companies").select("*").eq("id", p.company_id).single(),
      sb.from("profiles").select("*").eq("active", true).order("full_name"),
      sb.from("sites").select("*").eq("active", true).order("name"),
      sb.from("machines").select("*").eq("active", true).order("code"),
      sb.from("issues").select("*").order("created_at", { ascending: false }).limit(200),
      // Car users (0014). Until that step is run the table is missing; cars then just show no users.
      sb.from("car_users").select("machine_id,user_id"),
    ]);
    const cu = (carUsers.data ?? []) as { machine_id: string; user_id: string }[];
    const ms = ((machines.data ?? []) as Machine[]).map((m) => ({ ...m, user_ids: cu.filter((u) => u.machine_id === m.id).map((u) => u.user_id) }));
    const next = { company: c.data, people: people.data ?? [], sites: sites.data ?? [], machines: ms, issues: issues.data ?? [] };
    setRef(next);
    write("ref", next);
  }, [session]);

  useEffect(() => {
    if (session && online) reload();
  }, [session, online, reload]);

  // repairs update live for everyone
  useEffect(() => {
    if (!session) return;
    const ch = liveChannel("issues").on("postgres_changes", { event: "*", schema: "public", table: "issues" }, () => reload()).subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [session, reload]);

  const toast = useCallback((s: string) => {
    setMsg(s);
    setTimeout(() => setMsg((m) => (m === s ? "" : m)), 2800);
  }, []);

  const upsertEntry = async (e: Entry) => {
    const { queued: _q, ...row } = e;
    const { error } = await sb.from("day_entries").upsert({ ...row, company_id: me!.company_id, updated_at: new Date().toISOString() }, { onConflict: "user_id,work_date" });
    if (error) throw error;
  };

  const saveEntry = useCallback(
    async (e: Entry): Promise<"saved" | "queued"> => {
      try {
        if (!navigator.onLine) throw new Error("offline");
        await upsertEntry(e);
        return "saved";
      } catch (err) {
        // network trouble: keep it on the phone and send later
        const er = err as { code?: string; message?: string };
        console.error("save day failed", err);
        if (er.code && navigator.onLine) throw err;
        if (navigator.onLine) setOutboxErr(er.message || String(err));
        const next = [...read<Entry[]>("outbox", []).filter((x) => x.work_date !== e.work_date), { ...e, queued: true }];
        write("outbox", next);
        setOutbox(next);
        return "queued";
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me],
  );

  // send queued days when the signal comes back
  useEffect(() => {
    if (!online || !me || !outbox.length) return;
    (async () => {
      const left: Entry[] = [];
      let why = "";
      for (const e of outbox) {
        try {
          await upsertEntry(e);
        } catch (err) {
          const er = err as { code?: string; message?: string };
          why = [er.code, er.message || String(err)].filter(Boolean).join(" ");
          left.push(e);
        }
      }
      write("outbox", left);
      setOutbox(left);
      setOutboxErr(why);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, me, flushTick]);

  const setLang = (l: Lang) => {
    setLangState(l);
    write("lang", l);
    write("langSet", true);
    if (me) sb.from("profiles").update({ lang: l }).eq("id", me.id).then(() => {});
  };
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value: Ctx = {
    ...ref,
    session,
    ready,
    me: session ? me : null,
    lang,
    setLang,
    t,
    online,
    toast,
    reload,
    person: (id) => ref.people.find((p) => p.id === id),
    site: (id) => ref.sites.find((s) => s.id === id),
    machine: (id) => ref.machines.find((m) => m.id === id),
    outbox,
    outboxErr,
    flush: () => setFlushTick((x) => x + 1),
    saveEntry,
  };
  return (
    <C.Provider value={value}>
      {children}
      {msg && <div className="toast">{msg}</div>}
    </C.Provider>
  );
}
