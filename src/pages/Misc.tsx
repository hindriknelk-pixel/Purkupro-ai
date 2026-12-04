import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ClientPaper, Icon, Logo, SignaturePad, Wrench } from "../components";
import { useApp } from "../store";
import { configured, fn, sb } from "../lib/supabase";
import { dname, initials, today, perLbl } from "../lib/util";
import { LANGS, type Lang } from "../lib/strings";
import { translator } from "../lib/i18n";
import { AI_ON, mLabel, pubRole, usesMachines, type Profile, type Role, type Site } from "../lib/types";
import { IssueLink } from "./Hours";
import { RoomRowLink, useRooms } from "./Chat";
import { MachineForm } from "./Machines";
import { loginEmail, showLogin } from "../lib/login";
import { savePdf, sheetPdfName } from "../lib/pdf";

// ---------- Home ----------
export function Home() {
  const { t, lang, me, issues } = useApp();
  const [logged, setLogged] = useState<boolean | null>(null);
  const { rooms } = useRooms();
  useEffect(() => {
    sb.from("day_entries").select("id").eq("user_id", me!.id).eq("work_date", today()).then(({ data }) => setLogged(!!data?.length));
  }, [me]);
  const active = issues.filter((i) => i.status !== "fixed");
  const mine = issues.filter((i) => i.reported_by === me!.id).slice(0, 3);
  const list = me!.role === "mechanic" ? active : mine.length ? mine : active.slice(0, 3);
  const company = rooms.find((r) => r.kind === "company");
  const mach = usesMachines(me!.role);
  return (
    <>
      <div className="hero">
        <Logo big menu />
        <div className="hi"><b>{t("hello")}, {me!.full_name.split(" ")[0]}</b><small>{dname(today(), lang, { weekday: "long", day: "numeric", month: "long" })}</small></div>
      </div>
      <div className="stripe" style={{ margin: "0 -16px" }} />
      <div className="devnote">
        <Link className="wi" to="/bugs?from=%2F" aria-label={t("bugTitle")}><Wrench size={22} /></Link>
        <div>
          <p>{t("inDevNote")}</p>
          {mach && <p>{t("addMachineNote")}</p>}
        </div>
      </div>
      {logged !== null && <div className={"status " + (logged ? "ok" : "bad")}>{logged ? "✓" : "!"} {logged ? t("logged") : t("notLogged")}</div>}
      <div className="tiles">
        <Link className="tile y" to="/today"><Icon name="today" /><b>{t("quickLog")}</b></Link>
        {mach && <Link className="tile k" to="/report"><Icon name="issues" /><b>{t("quickIssue")}</b></Link>}
        {mach && (AI_ON
          ? <Link className="tile wide" to="/machines"><Icon name="ai" /><b>{t("quickAI")}</b></Link>
          : <div className="tile wide off" aria-disabled="true"><Icon name="ai" /><div><b>{t("quickAI")}</b><small>{t("inDev")}</small></div></div>)}
      </div>
      {company && (<><h2>{t("chat")}</h2><div className="list"><RoomRowLink r={company} /></div></>)}
      {mach && (<>
        <h2>{me!.role === "mechanic" ? t("openIss") : t("issues")}</h2>
        <div className="list">{list.length ? list.map((i) => <IssueLink key={i.id} id={i.id} />) : <p className="sub">{t("noIssues")}</p>}</div>
      </>)}
    </>
  );
}

// ---------- Login ----------
export function Login() {
  const { t, lang, setLang } = useApp();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [usePw, setUsePw] = useState(true);
  const [msg, setMsg] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    if (usePw) {
      const login = loginEmail(email);
      if (!login) return setMsg(t("badLogin"));
      const { error } = await sb.auth.signInWithPassword({ email: login, password: pw });
      if (error) setMsg(`${t("loginFailed")} (${error.message})`);
    } else {
      const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: location.origin } });
      setMsg(error ? `${t("loginFailed")} (${error.message})` : t("linkSent"));
    }
  };
  return (
    <div className="hero" style={{ minHeight: "100svh", margin: 0, justifyContent: "flex-start", gap: 28 }}>
      <Logo big />
      <form className="card" onSubmit={submit} style={{ position: "relative", zIndex: 2 }}>
        <h1>{t("signIn")}</h1>
        {!configured && <p className="note" style={{ color: "var(--red)" }}>VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing</p>}
        <label className="f" htmlFor="em">{t(usePw ? "emailOrPhone" : "email")}</label>
        <input type="text" id="em" inputMode={usePw ? "text" : "email"} autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        {usePw && (<><label className="f" htmlFor="pw">{t("password")}</label><input type="password" id="pw" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} style={{ width: "100%", fontSize: 16, padding: "11px 12px", border: "1.5px solid var(--line)", borderRadius: 10, minHeight: 46 }} /></>)}
        <button className="btn dark" type="submit" disabled={usePw ? !loginEmail(email) : !email.includes("@")}>{usePw ? t("signIn") : t("sendLink")}</button>
        <button className="linkbtn" type="button" style={{ marginTop: 10 }} onClick={() => setUsePw(!usePw)}>{usePw ? t("useLink") : t("usePassword")}</button>
        {msg && <p className="note">{msg}</p>}
        <div className="seg" style={{ marginTop: 14 }}>{LANGS.map((l) => <button type="button" key={l} className={"chip" + (l === lang ? " on" : "")} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}</div>
      </form>
    </div>
  );
}

// ---------- Office: people, sites, machines ----------
export function People({ part = "settings" }: { part?: "people" | "settings" }) {
  const { t, people, sites, machines, toast, reload } = useApp();
  const [inv, setInv] = useState({ email: "", full_name: "", role: "worker" as Role, lang: "fi" });
  const [site, setSite] = useState({ name: "", client_name: "", client_email: "", sign_period: "month" });
  const { me } = useApp();
  const [added, setAdded] = useState<{ name: string; email: string; lang: string; password: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const invite = async () => {
    setAdding(true);
    try {
      const { data: { session } } = await sb.auth.getSession();
      const r = await fetch("/api/add-person", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token ?? ""}` },
        body: JSON.stringify({ ...inv, login: inv.email }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error === "notSetUp" ? t("addNotSetUp") : j.error === "exists" ? t("addExists") : j.error === "officeOnly" ? t("addOfficeOnly") : j.error === "serverKey" ? t("addKeyWrong") + (j.detail ? " (" + j.detail + ")" : "") : j.error === "serverGrants" ? t("addGrants") : t("error") + " " + (j.error || r.status) + (j.detail ? " · " + j.detail : ""));
      setAdded({ name: inv.full_name.trim(), email: showLogin(j.email), lang: inv.lang, password: j.password });
      toast("✓ " + t("personAdded"));
      reload();
    } catch (e) {
      toast((e as Error).message || t("error"));
    }
    setAdding(false);
  };
  const shareWelcome = async (p = { name: inv.full_name.trim(), lang: inv.lang, email: inv.email.trim() }) => {
    const q = new URLSearchParams({ name: p.name, lang: p.lang, ...(loginEmail(p.email) ? { email: showLogin(loginEmail(p.email)!) } : {}) });
    const url = `${location.origin}/welcome?${q}`;
    const tt = translator(p.lang as Lang);
    const text = `${tt("welMsg").replace("{name}", p.name.split(" ")[0])}\n${url}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast("✓ " + t("bugCopied").split(".")[0]); }
    } catch { /* closed the share sheet */ }
  };
  const sharePw = async (pw: string) => {
    try {
      if (navigator.share) await navigator.share({ text: pw });
      else { await navigator.clipboard.writeText(pw); toast("✓ " + t("copied")); }
    } catch { /* closed */ }
  };
  const addSite = async () => {
    const { error } = await sb.from("sites").insert({ ...site, company_id: me!.company_id, client_name: site.client_name || null, client_email: site.client_email || null });
    toast(error ? t("error") : "✓ " + t("added"));
    if (!error) { setSite({ name: "", client_name: "", client_email: "", sign_period: "month" }); reload(); }
  };
  const inp = (v: string, f: (s: string) => void, id: string, label: string) => (
    <><label className="f" htmlFor={id}>{label}</label><input type="text" id={id} value={v} onChange={(e) => f(e.target.value)} /></>
  );
  return (
    <>
      <h1>{t(part === "people" ? "people" : "settings")}</h1>
      {part === "settings" && <Link className="btn ghost" to="/people">👥 {t("people")} ({people.length}) ›</Link>}
      {part === "people" && (<>
      <p className="sub">{t("peSub")}</p>
      <PeopleList />
      <div className="card" style={{ marginTop: 10 }}>
        <b>{t("addPerson")}</b>
        {inp(inv.full_name, (v) => setInv({ ...inv, full_name: v }), "iv-n", t("fullName"))}
        {inp(inv.email, (v) => setInv({ ...inv, email: v }), "iv-e", t("emailOrPhone"))}
        <p className="note" style={{ marginTop: 4 }}>{t("phoneHint")}</p>
        <label className="f" htmlFor="iv-r">{t("role")}</label>
        <select id="iv-r" value={inv.role} onChange={(e) => setInv({ ...inv, role: e.target.value as Role })}>{(["laborer", "worker", "mechanic", "boss"] as Role[]).map((r) => <option key={r} value={r}>{t("role_" + r)}</option>)}</select>
        <label className="f" htmlFor="iv-l">{t("peLang")}</label>
        <select id="iv-l" value={inv.lang} onChange={(e) => setInv({ ...inv, lang: e.target.value })}>{LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}</select>
        <button className="btn dark" disabled={adding || !inv.email.trim() || !inv.full_name.trim()} onClick={() => (loginEmail(inv.email) ? invite() : toast(t("badLogin")))}>{adding ? "…" : "＋ " + t("addPerson")}</button>
        <p className="note">{t("addPersonNote")}</p>
        <button className="btn ghost" disabled={!inv.full_name.trim()} onClick={() => shareWelcome()}>📲 {t("welShare")}</button>
      </div>
      {added && (
        <div className="card" style={{ marginTop: 10, borderColor: "var(--ok)", borderWidth: 2 }}>
          <b>✓ {added.name} · {added.email}</b>
          <p className="note" style={{ marginTop: 6 }}>{t("startPw")}</p>
          <p style={{ fontFamily: "ui-monospace, monospace", fontSize: 22, fontWeight: 800, margin: "4px 0 0", userSelect: "all" }}>{added.password}</p>
          <button className="btn dark" onClick={() => shareWelcome({ name: added.name, lang: added.lang, email: added.email })}>📲 1. {t("welShare")}</button>
          <button className="btn ghost" onClick={() => sharePw(added.password)}>🔑 2. {t("sharePw")}</button>
          <p className="note">{t(added.email.includes("@") ? "addedNote" : "addedNotePhone")}</p>
          <button className="linkbtn" onClick={() => setAdded(null)}>{t("done")}</button>
        </div>
      )}
      </>)}
      {part === "settings" && (<>
      <h2>{t("site")}</h2>
      <div className="list">{[...sites].sort((a, b) => Number(!!b.pending) - Number(!!a.pending)).map((s) => <SiteRow key={s.id} s={s} />)}</div>
      <div className="card" style={{ marginTop: 10 }}>
        <b>{t("addSite")}</b>
        {inp(site.name, (v) => setSite({ ...site, name: v }), "s-n", t("siteName"))}
        {inp(site.client_name, (v) => setSite({ ...site, client_name: v }), "s-c", t("clientName"))}
        {inp(site.client_email, (v) => setSite({ ...site, client_email: v }), "s-e", t("clientEmail"))}
        <label className="f" htmlFor="s-p">{t("signPeriod")}</label>
        <select id="s-p" value={site.sign_period} onChange={(e) => setSite({ ...site, sign_period: e.target.value })}><option value="half">{t("per_half")}</option><option value="month">{t("per_month")}</option></select>
        <button className="btn dark" disabled={!site.name.trim()} onClick={addSite}>{t("addSite")}</button>
      </div>
      <h2>{t("machines")}</h2>
      <p className="sub">{machines.map(mLabel).join(", ")}</p>
      <MachineForm />
      </>)}
    </>
  );
}

/** Everyone in the company, also people who are turned off. Office can change role and language, or turn someone off. */
// ---------- Contact links (phone, WhatsApp, email) ----------
function ContactLinks({ p }: { p: Profile }) {
  const { t } = useApp();
  const digits = (p.phone || "").replace(/\D/g, "");
  if (!p.phone && !p.email) return <small className="note" style={{ display: "block", marginTop: 6 }}>{t("coNone")}</small>;
  return (
    <div className="clinks">
      {p.phone && <a href={"tel:" + p.phone.replace(/[^\d+]/g, "")}>📞 {p.phone}</a>}
      {digits.length >= 8 && <a href={"https://wa.me/" + digits} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
      {p.email && <a href={"mailto:" + p.email}>✉️ {p.email}</a>}
    </div>
  );
}

function ContactEdit({ p, done }: { p: Profile; done: () => void }) {
  const { t, toast, reload } = useApp();
  const [c, setC] = useState({ phone: p.phone || "", email: p.email || "", shown_role: pubRole(p) });
  const save = async () => {
    const { error } = await sb.from("profiles").update({ phone: c.phone.trim() || null, email: c.email.trim() || null, ...(p.is_dev ? { shown_role: c.shown_role } : {}) }).eq("id", p.id);
    toast(error ? t("error") + " (" + error.message + ")" : "✓ " + t("saved2"));
    if (!error) { reload(); done(); }
  };
  return (
    <div style={{ marginTop: 6 }}>
      <label className="f" htmlFor={"cp-" + p.id}>{t("coPhone")}</label>
      <input type="tel" id={"cp-" + p.id} value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} placeholder="+358 40 123 4567" />
      <label className="f" htmlFor={"ce-" + p.id}>{t("coEmail")}</label>
      <input type="email" id={"ce-" + p.id} value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} />
      {p.is_dev && (<>
        <label className="f" htmlFor={"cr-" + p.id}>{t("shownRole")}</label>
        <select id={"cr-" + p.id} value={c.shown_role} onChange={(e) => setC({ ...c, shown_role: e.target.value as Role })}>{(["laborer", "worker", "mechanic", "boss"] as Role[]).map((r) => <option key={r} value={r}>{t("role_" + r)}</option>)}</select>
        <p className="note">{t("shownRoleNote")}</p>
      </>)}
      <button className="btn dark" onClick={save}>{t("saveBtn")}</button>
    </div>
  );
}

/** People page for operators and mechanics: everyone's contact info, read-only except your own. */
export function Contacts() {
  const { t, me, people } = useApp();
  const [edit, setEdit] = useState(false);
  return (
    <>
      <h1>{t("people")}</h1>
      <p className="sub">{t("coSub")}</p>
      <div className="list">
        {people.filter((p) => p.active).map((p) => {
          const self = p.id === me!.id;
          return (
            <div key={p.id} className="card">
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <span className="mico" style={{ width: 40, height: 40, borderRadius: "50%", fontWeight: 800, flex: "none" }}>{initials(p.full_name)}</span>
                <div className="grow"><b>{p.full_name}{self ? " · " + t("peYou") : ""}</b><small style={{ display: "block" }}>{t("role_" + pubRole(p))}{p.is_dev ? " · dev" : ""}</small></div>
                {self && <button className="linkbtn" style={{ flex: "none" }} aria-label={t("coMine")} onClick={() => setEdit(!edit)}>{edit ? "▴" : "✎"}</button>}
              </div>
              {self && edit ? <ContactEdit p={p} done={() => setEdit(false)} /> : <ContactLinks p={p} />}
            </div>
          );
        })}
      </div>
    </>
  );
}

function PeopleList() {
  const { t, me, toast, reload, people } = useApp();
  const [all, setAll] = useState<Profile[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState<{ role: Role; lang: Profile["lang"]; active: boolean; phone: string; email: string }>({ role: "worker", lang: "fi", active: true, phone: "", email: "" });
  const load = () => sb.from("profiles").select("*").order("full_name").then(({ data }) => setAll((data as Profile[]) ?? []));
  useEffect(() => { load(); }, [people]); // eslint-disable-line -- reload after Add person or an edit
  const edit = (p: Profile) => { setOpen(open === p.id ? null : p.id); setF({ role: pubRole(p), lang: p.lang, active: p.active, phone: p.phone || "", email: p.email || "" }); };
  const save = async (p: Profile) => {
    // A developer's real role is their "try the app as" switch; the office sets only what others see.
    const { role, ...rest } = f;
    const roles = p.is_dev ? { shown_role: role } : { role, shown_role: role };
    const { error } = await sb.from("profiles").update({ ...rest, ...roles, phone: f.phone.trim() || null, email: f.email.trim() || null }).eq("id", p.id);
    toast(error ? t("error") + " (" + error.message + ")" : "✓ " + t("saved2"));
    if (!error) { setOpen(null); load(); reload(); }
  };
  const seen = (p: Profile) => {
    if (!p.last_seen) return t("peNever");
    const m = Math.max(0, Math.round((Date.now() - new Date(p.last_seen).getTime()) / 60_000));
    if (m < 6) return "on";
    return t("peSeen").replace("{t}", m < 60 ? m + " min" : m < 48 * 60 ? Math.round(m / 60) + " h" : Math.round(m / 1440) + " " + t("days"));
  };
  if (!all) return <p className="sub">{t("loading")}</p>;
  const list = [...all].sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <div className="list">
      {list.map((p) => {
        const self = p.id === me!.id;
        return (
          <div key={p.id} className="card" style={{ opacity: p.active ? 1 : 0.55 }}>
            <button className="row" onClick={() => edit(p)} style={{ all: "unset", display: "flex", gap: 12, alignItems: "center", width: "100%", cursor: "pointer" }}>
              <span className="mico" style={{ width: 40, height: 40, borderRadius: "50%", fontWeight: 800, flex: "none" }}>{initials(p.full_name)}</span>
              <div className="grow"><b>{p.full_name}{self ? " · " + t("peYou") : ""}</b><small>{t("role_" + pubRole(p))} · {p.lang.toUpperCase()}{p.is_dev ? " · dev" : ""}{p.active ? "" : " · " + t("peOff")}</small>{p.active && <small style={{ display: "block", color: seen(p) === "on" ? "var(--ok)" : undefined }}>{seen(p) === "on" ? "● " + t("peOnline") : seen(p)}</small>}</div>
              <span aria-hidden style={{ opacity: 0.6 }}>{open === p.id ? "▴" : "✎"}</span>
            </button>
            {open !== p.id && <ContactLinks p={p} />}
            {open === p.id && (
              <div style={{ marginTop: 6 }}>
                <label className="f" htmlFor={"pp-" + p.id}>{t("coPhone")}</label>
                <input type="tel" id={"pp-" + p.id} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+358 40 123 4567" />
                <label className="f" htmlFor={"pe-" + p.id}>{t("coEmail")}</label>
                <input type="email" id={"pe-" + p.id} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
                <label className="f" htmlFor={"pr-" + p.id}>{t(p.is_dev ? "shownRole" : "role")}</label>
                <select id={"pr-" + p.id} value={f.role} disabled={self && !p.is_dev} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{(["laborer", "worker", "mechanic", "boss"] as Role[]).map((r) => <option key={r} value={r}>{t("role_" + r)}</option>)}</select>
                <label className="f" htmlFor={"pl-" + p.id}>{t("peLang")}</label>
                <select id={"pl-" + p.id} value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value as Profile["lang"] })}>{LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}</select>
                {!self && (
                  <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12 }}>
                    <input type="checkbox" checked={!f.active} onChange={(e) => setF({ ...f, active: !e.target.checked })} style={{ width: 22, height: 22 }} />
                    <span>{t("peTurnOff")}</span>
                  </label>
                )}
                {!self && !f.active && <p className="note">{t("peOffNote")}</p>}
                {p.is_dev && <p className="note">{t("shownRoleNote")}</p>}
                {self && !p.is_dev && <p className="note">{t("peSelfNote")}</p>}
                <button className="btn dark" onClick={() => save(p)}>{t("saveBtn")}</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Public signing page for the client ----------
type SheetView = Parameters<typeof ClientPaper>[0]["s"] & { company: { name: string; business_id: string | null; address: string | null }; site: string; client: string; worker: string; signature_hash?: string };

export function Sign() {
  const { token } = useParams();
  const { t } = useApp();
  const [s, setS] = useState<SheetView | null>(null);
  const [bad, setBad] = useState(false);
  const [name, setName] = useState("");
  const [png, setPng] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const paperRef = useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdf = async () => {
    const el = paperRef.current?.querySelector(".paper") as HTMLElement | null;
    if (!el || !s) return;
    setPdfBusy(true);
    try { await savePdf(el, sheetPdfName(s.worker, s.period_start, s.period_end), s.signature_hash ? "Kuittauksen tunniste / Signature ID: " + s.signature_hash : undefined); } catch { alert(t("pdfFail")); }
    setPdfBusy(false);
  };
  useEffect(() => {
    fn<SheetView>("sign-sheet", undefined, "GET", `?token=${encodeURIComponent(token!)}`).then((v) => (v?.company ? setS(v) : setBad(true))).catch(() => setBad(true));
  }, [token]);
  const sign = async () => {
    setBusy(true);
    try {
      const v = await fn<SheetView>("sign-sheet", { token, name, signature_png: png });
      if (!v?.company) throw new Error("bad");
      setS(v);
      window.scrollTo(0, 0);
    } catch {
      setBad(true);
    }
    setBusy(false);
  };
  return (
    <div className="app">
      <header className="top"><Logo /></header>
      <div className="stripe" />
      <main style={{ paddingBottom: 40 }}>
        {bad && <p className="sub">{t("signLinkInvalid")}</p>}
        {s && (
          <>
            {s.status === "signed" ? (
              <div className="done-box"><b>✓ {t("signedOk")}</b><p style={{ margin: "6px 0" }}>{t("signedNote")}</p><div className="hash">{s.signature_hash}</div></div>
            ) : (
              <><h1>{t("signH")}</h1><p className="sub">{s.company.name} · {perLbl(s.period_start, s.period_end)}</p></>
            )}
            <div ref={paperRef}><ClientPaper company={s.company} site={s.site} client={s.client} worker={s.worker} s={s} /></div>
            {s.status === "signed" && <button className="btn dark" disabled={pdfBusy} onClick={pdf}>⬇ {pdfBusy ? "…" : t("pdfSave")}</button>}
            {s.status !== "signed" && (
              <div className="card" style={{ marginTop: 14 }}>
                <label className="f" htmlFor="c-name" style={{ marginTop: 0 }}>{t("yourName")}</label>
                <input type="text" id="c-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                <label className="f">{t("drawSig")}</label>
                <SignaturePad onChange={setPng} />
                <button className="btn dark" disabled={busy || !png || name.trim().length < 2} onClick={sign}>{t("approve")}</button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** Worksites and their clients. Operators and mechanics add and fill these in too (the office is one person). */
export function Sites() {
  const { t, me, sites, toast, reload } = useApp();
  const [n, setN] = useState({ name: "", client_name: "", client_email: "", sign_period: "month" });
  const add = async () => {
    const { error } = await sb.from("sites").insert({ ...n, name: n.name.trim(), company_id: me!.company_id, client_name: n.client_name.trim() || null, client_email: n.client_email.trim() || null });
    toast(error ? t("error") + " (" + error.message + ")" : "✓ " + t("added"));
    if (!error) { setN({ name: "", client_name: "", client_email: "", sign_period: "month" }); reload(); }
  };
  const inp = (k: "name" | "client_name" | "client_email", label: string, ph = "") => (
    <><label className="f" htmlFor={"ns-" + k}>{label}</label><input type={k === "client_email" ? "email" : "text"} id={"ns-" + k} placeholder={ph} value={n[k]} onChange={(e) => setN({ ...n, [k]: e.target.value })} /></>
  );
  return (
    <>
      <h1>{t("sites")}</h1>
      <p className="sub">{t("sitesSub")}</p>
      <div className="list">{[...sites].sort((a, b) => Number(!!b.pending) - Number(!!a.pending) || a.name.localeCompare(b.name)).map((s) => <SiteRow key={s.id} s={s} />)}</div>
      <div className="card" style={{ marginTop: 10 }}>
        <b>{t("addSite")}</b>
        {inp("name", t("siteName"), "Kamreerintie 3, Espoo")}
        {inp("client_name", t("clientName"), "Aha-Best oy")}
        {inp("client_email", t("clientEmail"))}
        <label className="f" htmlFor="ns-p">{t("signPeriod")}</label>
        <select id="ns-p" value={n.sign_period} onChange={(e) => setN({ ...n, sign_period: e.target.value })}><option value="half">{t("per_half")}</option><option value="month">{t("per_month")}</option></select>
        <button className="btn dark" disabled={!n.name.trim()} onClick={add}>{t("addSite")}</button>
      </div>
    </>
  );
}

/** One site in settings: shows its client, or "client missing" for a site a worker typed in. Office can edit it. */
function SiteRow({ s }: { s: Site }) {
  const { t, me, toast, reload } = useApp();
  // Office and developers edit any site; others only their own or one still missing its client.
  const canEdit = me!.role === "boss" || !!me!.is_dev || s.created_by === me!.id || !!s.pending;
  const [f, setF] = useState<null | { name: string; client_name: string; client_email: string; sign_period: string }>(null);
  const save = async () => {
    if (!f) return;
    const { data, error } = await sb.from("sites").update({ name: f.name.trim(), client_name: f.client_name.trim() || null, client_email: f.client_email.trim() || null, sign_period: f.sign_period, pending: false }).eq("id", s.id).select("id");
    const err = error?.message ?? (data?.length ? "" : t("siteNotYours"));
    toast(err ? t("error") + " " + err : "✓ " + t("saved2"));
    if (!err) { setF(null); reload(); }
  };
  const field = (k: "name" | "client_name" | "client_email", label: string) => (
    <><label className="f" htmlFor={`se-${k}-${s.id}`}>{label}</label><input type="text" id={`se-${k}-${s.id}`} value={f![k]} onChange={(e) => setF({ ...f!, [k]: e.target.value })} /></>
  );
  if (f) return (
    <div className="card">
      {field("name", t("siteName"))}
      {field("client_name", t("clientName"))}
      {field("client_email", t("clientEmail"))}
      <label className="f" htmlFor={`se-p-${s.id}`}>{t("signPeriod")}</label>
      <select id={`se-p-${s.id}`} value={f.sign_period} onChange={(e) => setF({ ...f, sign_period: e.target.value })}><option value="half">{t("per_half")}</option><option value="month">{t("per_month")}</option></select>
      <p className="sub" style={{ marginTop: 6 }}>{t("ownWorkHint")}</p>
      <button className="btn dark" disabled={!f.name.trim()} onClick={save}>{t("saveBtn")}</button>
      <button className="btn ghost" onClick={() => setF(null)}>{t("cancel")}</button>
    </div>
  );
  return (
    <div className="card row">
      <div className="grow">
        <b>{s.name}</b>
        <small>{s.pending ? <span style={{ color: "var(--red)", fontWeight: 700 }}>{t("clientMissing")}</span> : s.client_name || "PurkuPro"} {s.client_email ? "· " + s.client_email : ""} · {t(s.sign_period === "half" ? "per_half" : "per_month")}</small>
      </div>
      {canEdit && <button className="btn ghost" style={{ width: "auto", marginTop: 0 }} onClick={() => setF({ name: s.name, client_name: s.client_name ?? "", client_email: s.client_email ?? "", sign_period: s.sign_period })}>✎ {t("editSite")}</button>}
    </div>
  );
}
