import { useCallback, useEffect, useState } from "react";
import { useApp } from "../store";
import { liveChannel, sb } from "../lib/supabase";
import { Pill } from "../components";
import { dname, pk, today } from "../lib/util";

export type Vacation = {
  id: string; user_id: string; start_date: string; end_date: string; note: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  decided_by: string | null; decided_at: string | null; decision_note: string | null; created_at: string;
};
const PILL: Record<Vacation["status"], string> = { pending: "sent", approved: "ok", rejected: "miss", cancelled: "draft" };
const dayCount = (v: { start_date: string; end_date: string }) => Math.round((pk(v.end_date).getTime() - pk(v.start_date).getTime()) / 864e5) + 1;
const overlaps = (a: Vacation, b: Vacation) => a.start_date <= b.end_date && b.start_date <= a.end_date;

/** Applications waiting for the office, for the red count on the menu. */
export function usePendingVacations() {
  const { me, online } = useApp();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!online || me!.role !== "boss") return setN(0);
    const load = () => sb.from("vacations").select("id", { count: "exact", head: true }).eq("status", "pending").then(({ count }) => setN(count ?? 0));
    load();
    const ch = liveChannel("vac-count").on("postgres_changes", { event: "*", schema: "public", table: "vacations" }, load).subscribe();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => { clearInterval(id); sb.removeChannel(ch); };
  }, [online, me]);
  return n;
}

/** Vacations tab: everyone applies; the office approves and sets reminders. */
export function VacationPage() {
  const { t, me, lang, online, people, toast } = useApp();
  const boss = me!.role === "boss";
  const [list, setList] = useState<Vacation[]>([]);
  const [days, setDays] = useState<number[]>([]);
  const [decide, setDecide] = useState<{ v: Vacation; approve: boolean } | null>(null);
  const [applyOpen, setApplyOpen] = useState(!boss);
  const [showPast, setShowPast] = useState(false);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      sb.from("vacations").select("*").order("start_date", { ascending: false }).limit(300),
      boss ? sb.from("vacation_reminder_days").select("days").order("days", { ascending: false }) : Promise.resolve({ data: [] as { days: number }[] }),
    ]);
    if (a.data) setList(a.data as Vacation[]);
    if (b.data) setDays((b.data as { days: number }[]).map((x) => x.days));
  }, [boss]);
  useEffect(() => { if (online) load(); }, [online, load]);

  const name = (id: string) => people.find((p) => p.id === id)?.full_name ?? "?";
  const range = (v: { start_date: string; end_date: string }) => {
    const o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "numeric" };
    return `${dname(v.start_date, lang, o)} – ${dname(v.end_date, lang, { ...o, year: "numeric" })}`;
  };
  const len = (v: Vacation) => { const n = dayCount(v); return `${n} ${t(n === 1 ? "vaDay" : "vaDays")}`; };
  const now = today();

  const mine = list.filter((v) => v.user_id === me!.id);
  const pending = list.filter((v) => v.status === "pending" && (boss || v.user_id === me!.id)).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const approved = list.filter((v) => v.status === "approved" && v.end_date >= now).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const offNow = approved.filter((v) => v.start_date <= now);
  const coming = approved.filter((v) => v.start_date > now);
  const past = list.filter((v) => !pending.includes(v) && !approved.includes(v));

  const cancel = async (v: Vacation) => {
    if (!confirm(t("vaCancelQ"))) return;
    const { error } = await sb.rpc("vacation_cancel", { vac: v.id });
    if (error) return toast(t("error") + " " + error.message);
    toast("✓ " + t("vaCancelled"));
    load();
  };

  const card = (v: Vacation, actions?: boolean) => {
    const also = boss ? approved.filter((x) => x.id !== v.id && x.user_id !== v.user_id && overlaps(x, v)) : [];
    const canCancel = v.user_id === me!.id && (v.status === "pending" || (v.status === "approved" && v.start_date > now));
    return (
      <div key={v.id} className="card" style={{ padding: "12px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
          <div style={{ minWidth: 0 }}>
            {boss && <b style={{ display: "block" }}>{name(v.user_id)}</b>}
            <span style={{ fontWeight: boss ? 400 : 700 }}>{range(v)}</span>
            <small style={{ color: "var(--mut)", whiteSpace: "nowrap" }}> · {len(v)}</small>
          </div>
          <Pill cls={PILL[v.status]}>{t("vaSt_" + v.status)}</Pill>
        </div>
        {v.note && <p style={{ margin: "6px 0 0" }}>{v.note}</p>}
        {v.decision_note && <p style={{ margin: "6px 0 0", color: "var(--mut)" }}><b>{t("vaFromOffice")}:</b> {v.decision_note}</p>}
        {also.length > 0 && <small style={{ display: "block", marginTop: 6, color: "var(--warn)" }}>{t("vaOverlap")}: {also.map((x) => name(x.user_id)).join(", ")}</small>}
        {actions && (
          <div className="chips" style={{ marginTop: 10 }}>
            <button className="btn sm" disabled={!online} onClick={() => setDecide({ v, approve: true })}>✓ {t("vaApprove")}</button>
            <button className="btn sm ghost" disabled={!online} onClick={() => setDecide({ v, approve: false })}>{t("vaReject")}</button>
          </div>
        )}
        {boss && !actions && v.status === "rejected" && v.end_date >= now && (
          <div className="chips" style={{ marginTop: 10 }}>
            <button className="btn sm ghost" disabled={!online} onClick={() => setDecide({ v, approve: true })}>✓ {t("vaApprove")}</button>
          </div>
        )}
        {boss && !actions && v.status === "approved" && v.start_date > now && v.user_id !== me!.id && (
          <div className="chips" style={{ marginTop: 10 }}>
            <button className="btn sm ghost" disabled={!online} onClick={() => setDecide({ v, approve: false })}>{t("vaReject")}</button>
          </div>
        )}
        {canCancel && <button className="linkbtn" style={{ marginTop: 8, color: "var(--red)" }} disabled={!online} onClick={() => cancel(v)}>{t("vaCancel")}</button>}
      </div>
    );
  };

  return (
    <>
      <h1>{t("vacation")}</h1>
      <p className="sub">{boss ? t("vaSubBoss") : t("vaSub")}</p>
      {!online && <div className="status bad" style={{ display: "block", marginBottom: 12 }}>{t("vaOffline")}</div>}

      {boss && (
        <>
          <h2>{t("vaWaiting")}{pending.length > 0 && ` (${pending.length})`}</h2>
          <div className="list">
            {pending.length === 0 && <p className="sub">–</p>}
            {pending.map((v) => card(v, true))}
          </div>
          {offNow.length > 0 && (
            <>
              <h2>{t("vaNowOff")}</h2>
              <div className="list">{offNow.map((v) => card(v))}</div>
            </>
          )}
          <h2>{t("vaUpcoming")}</h2>
          <div className="list">
            {coming.length === 0 && <p className="sub">{t("vaNoUpcoming")}</p>}
            {coming.map((v) => card(v))}
          </div>
          <Reminders days={days} onChange={load} />
        </>
      )}

      {applyOpen ? <ApplyForm onDone={() => { load(); if (boss) setApplyOpen(false); }} /> : (
        <button className="btn ghost" style={{ marginTop: 16 }} disabled={!online} onClick={() => setApplyOpen(true)}>+ {t("vaApply")}</button>
      )}

      {!boss && (
        <>
          <h2>{t("vaMine")}</h2>
          <div className="list">
            {mine.length === 0 && online && <p className="sub">{t("vaNone")}</p>}
            {mine.filter((v) => v.end_date >= now).reverse().map((v) => card(v))}
            {mine.filter((v) => v.end_date < now).map((v) => card(v))}
          </div>
        </>
      )}

      {boss && past.length > 0 && (
        <>
          <button className="linkbtn" style={{ marginTop: 16 }} onClick={() => setShowPast(!showPast)}>{t("vaPast")} ({past.length}) {showPast ? "▲" : "▼"}</button>
          {showPast && <div className="list" style={{ marginTop: 8 }}>{past.slice(0, 50).map((v) => card(v))}</div>}
        </>
      )}

      {decide && <DecideSheet v={decide.v} approve={decide.approve} who={name(decide.v.user_id)} range={range(decide.v)} onClose={() => setDecide(null)} onDone={() => { setDecide(null); load(); }} />}
    </>
  );
}

function ApplyForm({ onDone }: { onDone: () => void }) {
  const { t, online, toast } = useApp();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const bad = !!from && !!to && to < from;
  const ok = !!from && !!to && !bad;
  const send = async () => {
    setBusy(true);
    const { error } = await sb.from("vacations").insert({ start_date: from, end_date: to, note: note.trim() || null });
    setBusy(false);
    if (error) return toast(t("error") + " " + error.message);
    toast("✓ " + t("vaSent"));
    setFrom(""); setTo(""); setNote("");
    onDone();
  };
  return (
    <div className="card" style={{ marginTop: 16 }}>
      <b>{t("vaApply")}</b>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <label className="f" htmlFor="va-from">{t("vaFrom")}</label>
          <input id="va-from" type="date" value={from} min={today()} onChange={(e) => { setFrom(e.target.value); if (!to || to < e.target.value) setTo(e.target.value); }} />
        </div>
        <div>
          <label className="f" htmlFor="va-to">{t("vaTo")}</label>
          <input id="va-to" type="date" value={to} min={from || today()} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      {ok && <p className="note" style={{ margin: "6px 0 0" }}>{dayCount({ start_date: from, end_date: to })} {t(dayCount({ start_date: from, end_date: to }) === 1 ? "vaDay" : "vaDays")}</p>}
      {bad && <p className="note" style={{ margin: "6px 0 0", color: "var(--red)" }}>{t("vaBadDates")}</p>}
      <label className="f" htmlFor="va-note">{t("vaNote")}</label>
      <input id="va-note" type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("vaNotePh")} />
      <button className="btn dark" disabled={!ok || busy || !online} onClick={send}>{busy ? t("sending") : t("vaSend")}</button>
    </div>
  );
}

function DecideSheet({ v, approve, who, range, onClose, onDone }: { v: Vacation; approve: boolean; who: string; range: string; onClose: () => void; onDone: () => void }) {
  const { t, toast } = useApp();
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { error } = await sb.rpc("vacation_decide", { vac: v.id, approve, why: why.trim() || null });
    setBusy(false);
    if (error) return toast(t("error") + " " + error.message);
    toast("✓ " + t(approve ? "vaApproved" : "vaRejected"));
    onDone();
  };
  return (
    <div className="sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <h2 style={{ marginTop: 0 }}>{t(approve ? "vaApprove" : "vaReject")}: {who}</h2>
        <p className="sub">{range}{v.note ? ` · ${v.note}` : ""}</p>
        <label className="f" htmlFor="va-why">{t("vaWhy")}</label>
        <input id="va-why" type="text" maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} />
        <button className="btn dark" disabled={busy} onClick={save}>{busy ? t("sending") : t(approve ? "vaApprove" : "vaReject")}</button>
        <button className="btn ghost" onClick={onClose}>{t("cancel")}</button>
      </div>
    </div>
  );
}

function Reminders({ days, onChange }: { days: number[]; onChange: () => void }) {
  const { t, me, online, toast } = useApp();
  const [n, setN] = useState("");
  const [busy, setBusy] = useState(false);
  const val = Number(n);
  const ok = n.trim() !== "" && Number.isInteger(val) && val >= 0 && val <= 365 && !days.includes(val);
  const label = (d: number) => (d === 0 ? t("vaRemSame") : `${d} ${t(d === 1 ? "vaRemDay" : "vaRemDays")}`);
  const add = async (d: number) => {
    setBusy(true);
    const { error } = await sb.from("vacation_reminder_days").insert({ days: d, company_id: me!.company_id });
    setBusy(false);
    if (error) return toast(t("error") + " " + error.message);
    setN("");
    onChange();
  };
  const remove = async (d: number) => {
    const { error } = await sb.from("vacation_reminder_days").delete().eq("days", d);
    if (error) return toast(t("error") + " " + error.message);
    onChange();
  };
  return (
    <>
      <h2>🔔 {t("vaRem")}</h2>
      <div className="card">
        <p className="note" style={{ marginTop: 0 }}>{t("vaRemSub")}</p>
        {days.length === 0 && <p className="sub">{t("vaRemNone")}</p>}
        <div className="chips">
          {days.map((d) => (
            <button key={d} className="chip on" disabled={!online} onClick={() => remove(d)} aria-label={"× " + label(d)}>{label(d)} ×</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center" }}>
          <input type="text" inputMode="numeric" style={{ width: 90 }} value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, ""))} placeholder={t("vaRemPh")} aria-label={t("vaRemPh")} />
          <span>{t(val === 1 ? "vaRemDay" : "vaRemDays")}</span>
          <button className="btn sm" style={{ marginLeft: "auto" }} disabled={!ok || busy || !online} onClick={() => add(val)}>+ {t("vaRemAdd")}</button>
        </div>
      </div>
    </>
  );
}
