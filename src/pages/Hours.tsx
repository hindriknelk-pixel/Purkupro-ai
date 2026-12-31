import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ClientPaper, Icon, Logo, MonthNav, MonthPaper, Pill, Back, PdfButton, missingDays } from "../components";
import { cache, useApp } from "../store";
import { fn, sb, typedSiteId } from "../lib/supabase";
import { TASKS } from "../lib/strings";
import { taskName } from "../lib/i18n";
import { dname, fmt, hoursOf, isWeekday, lastDay, pad, perEnd, perLbl, periods, perStart, today, ymAdd, ymOf } from "../lib/util";
import { isOwn, mLabel, pubRole, usesMachines, type Entry, type Sheet } from "../lib/types";

/** A person's day entries for one month, with offline cache and queued days merged in. */
export function useEntries(userId: string | null | undefined, ym: string) {
  const { outbox, online } = useApp();
  const key = `entries:${userId ?? "all"}:${ym}`;
  const [rows, setRows] = useState<Entry[]>(() => cache.read(key, []));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!online || userId === undefined) return;
    let q = sb.from("day_entries").select("*").gte("work_date", `${ym}-01`).lte("work_date", `${ym}-${pad(lastDay(ym))}`).order("work_date");
    if (userId) q = q.eq("user_id", userId);
    q.then(({ data }) => {
      if (data) {
        setRows(data);
        cache.write(key, data);
      }
    });
  }, [key, online, tick, userId, ym]);
  const merged = useMemo(() => {
    const q = outbox.filter((e) => ymOf(e.work_date) === ym && (!userId || e.user_id === userId));
    return [...rows.filter((r) => !q.some((x) => x.work_date === r.work_date && x.user_id === r.user_id)), ...q].sort((a, b) => a.work_date.localeCompare(b.work_date));
  }, [rows, outbox, ym, userId]);
  return { entries: merged, refresh: () => setTick((x) => x + 1) };
}

// Open on the current month, so a day saved today shows up straight away.
// Last month is one tap back with the month arrows.
const defaultMonth = () => ymOf(today());

/** Monthly timesheet PDF (one person, or everyone with u = "all"), made by /api/month-pdf for the signed-in user. */
function MonthPdf({ u, ym, name, label, dark }: { u: string; ym: string; name: string; label: string; dark?: boolean }) {
  const init = async (): Promise<RequestInit> => {
    const { data } = await sb.auth.getSession();
    return { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` }, body: JSON.stringify({ u, ym }) };
  };
  return <PdfButton url="/api/month-pdf" init={init} name={`Tunnileht ${name} ${ym}.pdf`.replace(/[\\/:*?"<>|]/g, "")} label={label} dark={dark} />;
}
// The office does payroll in the first week, so its overview opens on last month then.

// ---------- Today ----------
export function Today() {
  const { t, lang, me, sites, machines, saveEntry, toast, reload } = useApp();
  const [newSite, setNewSite] = useState<string | null>(null);
  const [sel, setSel] = useState(today());
  // The date strip covers this month and all of last month, whichever day is open.
  const now = today(), thisYm = ymOf(now), lastYm = ymAdd(thisYm, -1);
  const { entries: cur, refresh: refreshCur } = useEntries(me!.id, thisYm);
  const { entries: prev, refresh: refreshPrev } = useEntries(me!.id, lastYm);
  const all = [...prev, ...cur];
  const ex = all.find((e) => e.work_date === sel);
  const last = all.filter((e) => e.work_date < sel).pop();
  const halli = sites.find((s) => isOwn(s));
  const base: Entry = ex ?? {
    user_id: me!.id, work_date: sel, site_id: last?.site_id ?? halli?.id ?? sites[0]?.id ?? "", task: last?.task ?? "purku",
    start_time: last?.start_time ?? "07:00", end_time: last?.end_time ?? "15:30", break_min: last?.break_min ?? 30,
    paid_hours: 0, client_hours: 0, reason: null, machine_id: last?.machine_id ?? null,
  };
  const [F, setF] = useState<Entry & { same: boolean }>({ ...base, same: !base.reason });
  useEffect(() => { setF({ ...base, work_date: sel, same: !base.reason }); setNewSite(null); }, [sel, ex?.work_date, ex?.start_time]); // eslint-disable-line
  const site = sites.find((s) => s.id === F.site_id);
  const own = newSite === null && isOwn(site);
  const paid = hoursOf(F.start_time.slice(0, 5), F.end_time.slice(0, 5), F.break_min);
  const client = own ? 0 : F.same ? paid : Math.min(Number(F.client_hours), paid);
  const set = (p: Partial<typeof F>) => setF((f) => ({ ...f, ...p }));

  // Opens at today (the right end); swipe back for earlier days.
  const stripRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (stripRef.current) stripRef.current.scrollLeft = stripRef.current.scrollWidth;
  }, [now]);
  const days = [lastYm, thisYm].flatMap((m) => Array.from({ length: m === thisYm ? +now.slice(8) : lastDay(m) }, (_, i) => `${m}-${pad(i + 1)}`));
  const strip = days.map((k) => {
    const done = all.some((e) => e.work_date === k);
    return (
      <Fragment key={k}>
        {k.endsWith("-01") && <span className="strip-m">{dname(k, lang, { month: "short" })}</span>}
        <button className={`day ${done ? "done" : !isWeekday(k) ? "wk" : k < now ? "miss" : ""} ${k === sel ? "sel" : ""}`} onClick={() => setSel(k)}>
          {dname(k, lang, { weekday: "short" })}<b>{+k.slice(8)}</b>
        </button>
      </Fragment>
    );
  });

  const pickSite = (id: string) => {
    setNewSite(null);
    const s = sites.find((x) => x.id === id);
    set({ site_id: id, ...(isOwn(s) ? { task: "halli", machine_id: null } : F.task === "halli" ? { task: "purku" } : {}) });
  };
  const save = async () => {
    let site_id = F.site_id;
    if (newSite !== null && newSite.trim()) {
      // A typed site: reuse one with the same name, else add it for the office to complete.
      const known = sites.some((s) => s.name.trim().toLowerCase() === newSite.trim().replace(/\s+/g, " ").toLowerCase());
      if (!known && !navigator.onLine) return toast(t("newSiteOffline"));
      try {
        site_id = await typedSiteId(newSite, sites, me!.company_id);
      } catch (err) {
        console.error("add site", err);
        return toast(t("error") + " " + ((err as Error).message || ""));
      }
      setNewSite(null);
      set({ site_id });
      reload();
    }
    const e: Entry = {
      user_id: me!.id, work_date: sel, site_id, task: F.task.trim(), start_time: F.start_time.slice(0, 5), end_time: F.end_time.slice(0, 5), break_min: F.break_min,
      paid_hours: paid, client_hours: client, machine_id: F.machine_id || null,
      reason: own ? "r_own" : client < paid ? F.reason || "r_travel" : null,
    };
    try {
      const r = await saveEntry(e);
      toast(r === "saved" ? "✓ " + t("saved") : navigator.onLine ? t("notSent") : "✓ " + t("offline"));
      (ymOf(sel) === thisYm ? refreshCur : refreshPrev)();
    } catch {
      toast(t("error"));
    }
  };

  return (
    <>
      <h1>{t("todayH")}</h1>
      <p className="sub">{dname(sel, lang, { weekday: "long", day: "numeric", month: "long" })} · {t("todaySub")}</p>
      <div className="strip" ref={stripRef}>{strip}</div>
      <div className="card">
        <label className="f" htmlFor="f-site" style={{ marginTop: 0 }}>{t("site")}</label>
        <input type="text" id="f-site" autoComplete="off" className={newSite?.trim() ? "filled" : ""} placeholder={t("newSiteHint")}
          value={newSite ?? site?.name ?? ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = e.target.value, hit = sites.find((x) => x.name.trim().toLowerCase() === v.trim().toLowerCase());
            if (hit) pickSite(hit.id);
            else { setNewSite(v); if (F.task === "halli") set({ task: "purku" }); }
          }} />
        {newSite?.trim() ? <p className="sub" style={{ margin: "6px 0 0" }}>+ {t("newSite")}: <b>{newSite.trim()}</b></p> : null}
        <div className="chips" style={{ marginTop: 8 }}>
          {sites.filter((x) => !newSite?.trim() || x.name.toLowerCase().includes(newSite.trim().toLowerCase())).map((x) => (
            <button key={x.id} className={"chip" + (newSite === null && x.id === F.site_id ? " on" : "")} onClick={() => pickSite(x.id)}>{x.name}</button>
          ))}
        </div>
        <label className="f">{t("task")}</label>
        <div className="chips">
          {Object.keys(TASKS).map((k) => <button key={k} className={"chip" + (k === F.task ? " on" : "")} onClick={() => set({ task: k })}>{taskName(k, lang)}</button>)}
        </div>
        <input type="text" aria-label={t("taskOwn")} placeholder={t("taskOwn")} style={{ marginTop: 8 }} className={TASKS[F.task] ? "" : "filled"}
          value={TASKS[F.task] ? "" : F.task} maxLength={80}
          onChange={(e) => set({ task: e.target.value })} onBlur={(e) => !e.target.value.trim() && set({ task: "purku" })} />
        <div className="three">
          <div><label className="f" htmlFor="f-start">{t("start")}</label><input type="time" id="f-start" step={900} value={F.start_time.slice(0, 5)} onChange={(e) => e.target.value && set({ start_time: e.target.value })} /></div>
          <div><label className="f" htmlFor="f-end">{t("end")}</label><input type="time" id="f-end" step={900} value={F.end_time.slice(0, 5)} onChange={(e) => e.target.value && set({ end_time: e.target.value })} /></div>
          <div><label className="f" htmlFor="f-brk">{t("brk")}</label><select id="f-brk" value={F.break_min} onChange={(e) => set({ break_min: +e.target.value })}>{[0, 30, 45, 60].map((b) => <option key={b} value={b}>{b} min</option>)}</select></div>
        </div>
        {usesMachines(me!.role) && (<>
          <label className="f" htmlFor="f-mach">{t("machine")}</label>
          <select id="f-mach" value={F.machine_id ?? ""} onChange={(e) => set({ machine_id: e.target.value || null })}>
            <option value="">{t("noMachine")}</option>
            {machines.filter((m) => m.kind !== "tool" && m.kind !== "car").map((m) => <option key={m.id} value={m.id}>{mLabel(m)}</option>)}
          </select>
        </>)}
        {!own && (
          <label className="switch"><input type="checkbox" checked={F.same} onChange={(e) => set({ same: e.target.checked, client_hours: Math.max(0, paid - 0.5), reason: F.reason || "r_travel" })} />{t("same")}</label>
        )}
        <div className="hrs">
          <div className="hbox"><small>{t("paid")}</small><b>{fmt(paid, lang)}</b> h</div>
          <div className="hbox c">
            <small>{t("billed")}{own ? " · " + t("r_own") : ""}</small><b>{fmt(client, lang)}</b> h
            {!own && !F.same && (
              <div className="step">
                <button aria-label="-0.5" onClick={() => set({ client_hours: Math.max(0, client - 0.5) })}>−</button>
                <button aria-label="+0.5" onClick={() => set({ client_hours: Math.min(paid, client + 0.5) })}>+</button>
              </div>
            )}
          </div>
        </div>
        {!own && !F.same && (
          <>
            <label className="f">{t("why")}</label>
            <div className="chips">{["r_travel", "r_repair", "r_own"].map((r) => <button key={r} className={"chip" + (F.reason === r ? " on" : "")} onClick={() => set({ reason: r })}>{t(r)}</button>)}</div>
          </>
        )}
        <button className="btn" onClick={save} disabled={(newSite !== null ? !newSite.trim() : !F.site_id) || !F.task.trim()}>{ex ? t("update") : t("save")}</button>
        <p className="note">✓ {t("offline")}</p>
      </div>
    </>
  );
}

// ---------- Month ----------
export function Month() {
  const { t, me, toast } = useApp();
  const [ym, setYm] = useState(defaultMonth);
  const { entries } = useEntries(me!.id, ym);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    sb.from("month_submissions").select("month").eq("user_id", me!.id).eq("month", `${ym}-01`).then(({ data }) => setSent(!!data?.length));
  }, [ym, me]);
  const send = async () => {
    const { error } = await sb.from("month_submissions").upsert({ user_id: me!.id, company_id: me!.company_id, month: `${ym}-01` });
    if (error) return toast(t("error"));
    setSent(true);
    toast("✓ " + t("sentBoss"));
  };
  return (
    <>
      <h1>{t("monthH")}</h1>
      <p className="sub">{t("monthSub")}</p>
      <MonthNav ym={ym} setYm={setYm} />
      <MonthPaper name={me!.full_name} ym={ym} entries={entries} />
      <button className={"btn " + (sent ? "ghost" : "dark")} disabled={sent || !entries.length} onClick={send}>{sent ? "✓ " + t("sentBoss") : t("sendBoss")}</button>
      {entries.length > 0 && <MonthPdf u={me!.id} ym={ym} name={me!.full_name} label={t("monthPdf")} dark={false} />}
    </>
  );
}

// ---------- Client sheets ----------
type Draft = { site_id: string; start: string; end: string; rows: Entry[]; sheet?: Sheet };

function useSheets(userId: string | null) {
  const { sites } = useApp();
  const [sheets, setSheets] = useState<Sheet[]>(() => cache.read(`sheets:${userId}`, []));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let q = sb.from("client_sheets").select("*").order("period_start", { ascending: false }).limit(300);
    if (userId) q = q.eq("user_id", userId);
    q.then(({ data }) => {
      if (data) {
        setSheets(data);
        cache.write(`sheets:${userId}`, data);
      }
    });
  }, [userId, tick]);
  return { sheets, sites, refresh: () => setTick((x) => x + 1) };
}

/** Every site + period a worker has client hours in, last two months, with its sheet if sent. */
function useDrafts(userId: string) {
  const ym = ymOf(today());
  const a = useEntries(userId, ymAdd(ym, -1)), b = useEntries(userId, ym);
  const { sheets, sites, refresh } = useSheets(userId);
  const drafts: Draft[] = [];
  for (const m of [ym, ymAdd(ym, -1)])
    for (const s of sites.filter((x) => x.client_name))
      for (const p of periods(s.sign_period, m).reverse()) {
        const start = perStart(m, p), end = perEnd(m, p);
        const rows = [...a.entries, ...b.entries].filter((e) => e.site_id === s.id && e.work_date >= start && e.work_date <= end);
        const sheet = sheets.find((x) => x.site_id === s.id && x.period_start === start);
        if (rows.length || sheet) drafts.push({ site_id: s.id, start, end, rows, sheet });
      }
  // older sheets that were already sent
  for (const sh of sheets) if (!drafts.some((d) => d.sheet?.id === sh.id)) drafts.push({ site_id: sh.site_id, start: sh.period_start, end: sh.period_end, rows: [], sheet: sh });
  return { drafts, refresh };
}

const status = (d: Draft) => d.sheet?.status ?? "draft";

export function Sheets() {
  const { t, lang, me, site } = useApp();
  const { drafts } = useDrafts(me!.id);
  if (me!.role === "boss") return <AllSheets />;
  return (
    <>
      <h1>{t("sheetsH")}</h1>
      <p className="sub">{t("sheetsSub")}</p>
      <div className="list">
        {drafts.map((d) => {
          const s = site(d.site_id), st = status(d), total = d.sheet ? Number(d.sheet.total_hours) : d.rows.reduce((a, r) => a + Number(r.client_hours), 0);
          return (
            <Link key={d.site_id + d.start} className="card row" to={`/sheets/${d.site_id}/${d.start}`}>
              <div className="grow"><b>{s?.client_name}</b><small>{s?.name} · {perLbl(d.start, d.end)}</small><br /><small>{fmt(total, lang)} h{d.sheet?.signed_name ? ` · ${t("signedBy")} ${d.sheet.signed_name}` : ""}</small></div>
              <Pill cls={st}>{t("st_" + st)}</Pill>
            </Link>
          );
        })}
      </div>
    </>
  );
}

function AllSheets() {
  const { t, lang, site, person } = useApp();
  const { sheets } = useSheets(null);
  const [only, setOnly] = useState(true);
  const list = sheets.filter((s) => !only || s.status !== "signed");
  return (
    <>
      <h1>{t("allSheets")}</h1>
      <p className="sub">{t("sheetsSub")}</p>
      <div className="seg">
        <button className={"chip" + (only ? " on" : "")} onClick={() => setOnly(true)}>{t("onlyOpen")}</button>
        <button className={"chip" + (!only ? " on" : "")} onClick={() => setOnly(false)}>{t("all")}</button>
      </div>
      <div className="list">
        {list.map((s) => (
          <Link key={s.id} className="card row" to={`/sheets/${s.site_id}/${s.period_start}?u=${s.user_id}`}>
            <div className="grow"><b>{person(s.user_id)?.full_name}</b><small>{site(s.site_id)?.client_name} · {perLbl(s.period_start, s.period_end)}</small><br /><small>{fmt(Number(s.total_hours), lang)} h{s.signed_name ? ` · ${t("signedBy")} ${s.signed_name}` : ""}</small></div>
            <Pill cls={s.status}>{t("st_" + s.status)}</Pill>
          </Link>
        ))}
      </div>
    </>
  );
}

export function SheetDetail() {
  const { siteId, start } = useParams();
  const u = new URLSearchParams(location.search).get("u");
  const { t, me, site, person, company, machine, toast } = useApp();
  const nav = useNavigate();
  const owner = u || me!.id;
  const { entries } = useEntries(owner, start!.slice(0, 7));
  const { sheets, refresh } = useSheets(owner);
  const s = site(siteId!)!;
  const sheet = sheets.find((x) => x.site_id === siteId && x.period_start === start);
  const p = s ? periods(s.sign_period, start!.slice(0, 7)).find((x) => perStart(start!.slice(0, 7), x) === start) : undefined;
  const end = sheet?.period_end ?? (p ? perEnd(start!.slice(0, 7), p) : start!);
  const rows = entries.filter((e) => e.site_id === siteId && e.work_date >= start! && e.work_date <= end);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  if (!s || !company) return null;
  // The machine of each day (null = without one). A machine removed from the list since then has no name here; the sent sheet names it.
  const dayMachine = (r: Entry) => (r.machine_id ? (machine(r.machine_id) ? mLabel(machine(r.machine_id)!) : "PurkuPro kone") : null);
  const usedMachines = [...new Set(rows.map(dayMachine).filter((m): m is string => !!m))];
  const preview = sheet ?? {
    period_start: start!, period_end: end, status: "sent" as const, signed_name: null, signed_at: null, signature_png: null,
    rows: rows.map((r) => ({ date: r.work_date, task: TASKS[r.task]?.fi ?? r.task, hours: Number(r.client_hours), machine: dayMachine(r) })),
    machines: usedMachines, total_hours: rows.reduce((a, r) => a + Number(r.client_hours), 0),
  };
  const st = sheet?.status ?? "draft";
  const send = async () => {
    setBusy(true);
    try {
      const r = await fn<{ link: string; emailed: boolean }>("send-sheet", { site_id: s.id, period_start: start, period_end: end });
      refresh();
      if (r.emailed) toast("✓ " + t("sentToClient"));
      else setLink(r.link);
    } catch (e) {
      const c = (e as { code?: string }).code;
      toast(c === "noDays" ? t("sendNoDays") : c === "noClient" ? t("sendNoClient") : c === "alreadySigned" ? t("sendSigned") : c === "notSetUp" ? t("addNotSetUp") : t("error") + (c ? " (" + c + ")" : ""));
    }
    setBusy(false);
  };
  const shareLink = async () => {
    const text = `Tuntilappu ${s.name}: ${link}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(link); toast("✓ " + t("copied")); }
    } catch { /* closed */ }
  };
  return (
    <>
      <Back onClick={() => nav(-1)} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <b>{s.client_name}</b>
        <Pill cls={st}>{t("st_" + st)}</Pill>
      </div>
      <ClientPaper company={company} site={s.name} client={s.client_name ?? ""} worker={person(owner)?.full_name ?? ""} s={preview} />
      {sheet?.sign_token && <PdfButton url={`/api/sheet-pdf?token=${sheet.sign_token}`} name={`Tuntilappu ${person(owner)?.full_name ?? ""} ${sheet.period_start}.pdf`.replace(/[\\/:*?"<>|]/g, "")} label={t("pdfSave")} dark={st === "signed"} />}
      {owner === me!.id && st !== "signed" && (
        <button className="btn dark" disabled={busy || !rows.length} onClick={send}>{busy ? t("sending") : t("sendSign")}</button>
      )}
      {!sheet && rows.length > 0 && !usedMachines.length && <p className="note">{t("sheetNoMachine")}</p>}
      {st !== "signed" && <p className="note">{t("emailTo")}: {s.client_email || "—"}</p>}
      {link && (
        <div className="card" style={{ marginTop: 12 }}>
          <p style={{ marginTop: 0 }}>{t("emailFallback")}</p>
          <p className="hash">{link}</p>
          <button className="btn dark" onClick={shareLink}>📲 {t("shareLink")}</button>
        </div>
      )}
    </>
  );
}

// ---------- Office overview ----------
export function Overview() {
  const { t, lang, me, people, sites, issues, site, person, machine } = useApp();
  const [ym, setYm] = useState(() => ymOf(today()));
  const { entries } = useEntries(null, ym);
  const { sheets } = useSheets(null);
  const [subs, setSubs] = useState<string[]>([]);
  const nav = useNavigate();
  useEffect(() => {
    sb.from("month_submissions").select("user_id").eq("month", `${ym}-01`).then(({ data }) => setSubs(data?.map((d) => d.user_id) ?? []));
  }, [ym]);
  // Everyone who logs hours: not office, but anyone with entries this month (a developer may be trying the office view).
  const W = people.filter((p) => pubRole(p) !== "boss" || entries.some((e) => e.user_id === p.id));
  const monthSheets = sheets.filter((s) => ymOf(s.period_start) === ym).sort((a, b) => (a.status === b.status ? 0 : a.status === "sent" ? -1 : 1));
  const R = W.map((w) => {
    const es = entries.filter((e) => e.user_id === w.id);
    return {
      w, n: es.length, paid: es.reduce((a, e) => a + Number(e.paid_hours), 0), cl: es.reduce((a, e) => a + Number(e.client_hours), 0),
      miss: missingDays(es, ym), open: sheets.filter((s) => s.user_id === w.id && s.status !== "signed" && ymOf(s.period_start) === ym).length,
    };
  });
  const P = R.reduce((a, r) => a + r.paid, 0), B = R.reduce((a, r) => a + r.cl, 0), O = R.reduce((a, r) => a + r.open, 0), mx = Math.max(1, ...R.map((r) => r.paid));
  const bySite = sites.map((s) => ({ s, p: entries.filter((e) => e.site_id === s.id).reduce((a, e) => a + Number(e.paid_hours), 0), c: entries.filter((e) => e.site_id === s.id).reduce((a, e) => a + Number(e.client_hours), 0) }));

  const exportCsv = () => {
    // Generic payroll CSV (semicolon, comma decimals, UTF-8 BOM). Joosep import format to be matched later.
    const head = "tootaja;kuupaev;objekt;tellija;too;algus;lopp;paus_min;palgatunnid;kliendi_tunnid;pohjus;masin";
    const lines = entries.map((e) => [person(e.user_id)?.full_name, e.work_date, site(e.site_id)?.name, site(e.site_id)?.client_name ?? "", TASKS[e.task]?.et ?? e.task, e.start_time.slice(0, 5), e.end_time.slice(0, 5), e.break_min, String(e.paid_hours).replace(".", ","), String(e.client_hours).replace(".", ","), e.reason ? t(e.reason) : "", e.machine_id && machine(e.machine_id) ? mLabel(machine(e.machine_id)!) : ""].map((v) => String(v ?? "").replace(/[;\n]/g, " ")).join(";"));
    const blob = new Blob(["﻿" + [head, ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `purkupro-tunnid-${ym}.csv`;
    a.click();
  };

  return (
    <>
      <div className="hero">
        <Logo big menu />
        <div className="hi"><b>{t("hello")}, {me!.full_name.split(" ")[0]}</b><small>{dname(today(), lang, { weekday: "long", day: "numeric", month: "long" })}</small></div>
      </div>
      <div className="stripe" style={{ margin: "0 -16px" }} />
      <h1>{t("overview")}</h1>
      <p className="sub">{t("bossSub")}</p>
      <MonthNav ym={ym} setYm={setYm} />
      <div className="kpis">
        <div className="kpi k"><small>{t("kPaid")}</small><span className="big">{fmt(P, lang)}</span> h</div>
        <div className="kpi y"><small>{t("kBilled")}</small><span className="big">{fmt(B, lang)}</span> h</div>
        <div className="kpi"><small>{t("kUnbilled")}</small><span className="big">{fmt(P - B, lang)}</span> h</div>
        <div className="kpi"><small>{t("kOpen")}</small><span className="big" style={{ color: O ? "var(--red)" : "inherit" }}>{O}</span></div>
      </div>
      <h2>{t("workers")}</h2>
      <div className="legend"><span><i />{t("legP")}</span><span><i className="c" />{t("legB")}</span></div>
      <div className="list">
        {R.map((r) => (
          <button key={r.w.id} className="card row" style={{ display: "block" }} onClick={() => nav(`/overview/${r.w.id}/${ym}`)}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>{r.w.full_name}</b><span style={{ whiteSpace: "nowrap", fontWeight: 700 }}>{fmt(r.paid, lang)} / {fmt(r.cl, lang)} h</span></div>
            <small>{r.n} {t("days")} · {t("role_" + pubRole(r.w))}</small>
            <div className="bar"><i style={{ width: `${(r.paid / mx) * 100}%` }} /></div>
            <div className="bar"><i className="c" style={{ width: `${(r.cl / mx) * 100}%` }} /></div>
            <div className="flags">
              {r.miss.slice(0, 4).map((k) => <Pill key={k} cls="miss">{+k.slice(8)}.{+k.slice(5, 7)} {t("missing")}</Pill>)}
              {r.miss.length > 4 && <Pill cls="miss">+{r.miss.length - 4}</Pill>}
              {r.open > 0 && <Pill cls="sent">{r.open} {t("unsigned")}</Pill>}
              {subs.includes(r.w.id) ? <Pill cls="signed">✓ {t("sentBoss")}</Pill> : <Pill cls="draft">{t("monthNotSent")}</Pill>}
            </div>
          </button>
        ))}
      </div>
      <h2>{t("allSheets")}</h2>
      <div className="list">
        {!monthSheets.length && <p className="sub">{t("noSheetsMonth")}</p>}
        {monthSheets.map((s) => (
          <Link key={s.id} className="card row" to={`/sheets/${s.site_id}/${s.period_start}?u=${s.user_id}`}>
            <div className="grow"><b>{person(s.user_id)?.full_name}</b><small>{site(s.site_id)?.client_name} · {perLbl(s.period_start, s.period_end)}</small><br /><small>{fmt(Number(s.total_hours), lang)} h{s.signed_name ? ` · ${t("signedBy")} ${s.signed_name}` : ""}</small></div>
            <Pill cls={s.status}>{t("st_" + s.status)}</Pill>
          </Link>
        ))}
      </div>
      <h2>{t("bySite")}</h2>
      <div className="card scroll">
        <table>
          <thead><tr><th>{t("site")}</th><th className="num">{t("legP")}</th><th className="num">{t("legB")}</th></tr></thead>
          <tbody>{bySite.map((x) => <tr key={x.s.id}><td className="w">{x.s.name}<br /><small style={{ color: "var(--mut)" }}>{x.s.client_name || (x.s.pending ? t("clientMissing") : "PurkuPro")}</small></td><td className="num">{fmt(x.p, lang)}</td><td className="num">{fmt(x.c, lang)}</td></tr>)}</tbody>
        </table>
      </div>
      <button className="btn dark" onClick={exportCsv} disabled={!entries.length}>{t("export")}</button>
      {entries.length > 0 && <MonthPdf u="all" ym={ym} name="kõik" label={t("allPdf")} dark={false} />}
      <h2>{t("openIss")}</h2>
      <div className="list">{issues.filter((i) => i.status !== "fixed").map((i) => <IssueLink key={i.id} id={i.id} />)}</div>
    </>
  );
}

export function WorkerMonth() {
  const { uid, ym } = useParams();
  const { t, person } = useApp();
  const nav = useNavigate();
  const { entries } = useEntries(uid!, ym!);
  return (
    <>
      <Back onClick={() => nav(-1)} />
      <MonthPaper name={person(uid!)?.full_name ?? ""} ym={ym!} entries={entries} />
      <MonthPdf u={uid!} ym={ym!} name={person(uid!)?.full_name ?? ""} label={t("monthPdf")} />
    </>
  );
}

export function IssueLink({ id }: { id: string }) {
  const { t, issues, machine, person } = useApp();
  const i = issues.find((x) => x.id === id);
  const m = i && machine(i.machine_id);
  if (!i || !m) return null;
  return (
    <Link className="card row" to={`/machines/${m.id}#i-${i.id}`}>
      <span className="mico" style={{ width: 44, height: 44 }}><Icon name={m.kind} /></span>
      <div className="grow"><b>{mLabel(m)}</b><small>{i.text.length > 70 ? i.text.slice(0, 68) + "…" : i.text}</small><br /><small>{person(i.reported_by)?.full_name} · {new Date(i.created_at).toLocaleDateString("fi")}</small></div>
      <Pill cls={i.status}>{t("is_" + i.status)}</Pill>
    </Link>
  );
}
