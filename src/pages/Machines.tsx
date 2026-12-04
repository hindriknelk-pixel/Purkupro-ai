import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Back, Icon, machineStatus, Photo, Pill, ST_LABEL } from "../components";
import { useApp } from "../store";
import { fn, sb, uploadPhoto } from "../lib/supabase";
import { blobToBase64, fmt, shrink } from "../lib/util";
import { AI_ON, isCar, mLabel, type AiMsg, type Issue, type Machine, type Note, type Profile } from "../lib/types";

/** Cars: only the office, mechanics, the person who added it and its users may change it (same rule as the database). */
export const canEditCar = (m: Machine, me: Profile | null) =>
  !!me && (!isCar(m) || me.role === "boss" || me.role === "mechanic" || m.created_by === me.id || !!m.user_ids?.includes(me.id));
import { IssueLink } from "./Hours";

/** Add a machine or tool, or edit one. Operators, mechanics and the office can do both. */
export function MachineForm({ m, onDone, car: carProp }: { m?: Machine; onDone?: () => void; car?: boolean }) {
  const { t, me, toast, reload, people } = useApp();
  const car = m ? isCar(m) : !!carProp;
  const init = { name: m?.name ?? "", type: m?.type ?? "", serial: m?.serial ?? "", kind: m?.kind ?? (car ? "car" : "excav"), hours: m ? String(m.hours) : "", service_every: String(m?.service_every ?? (car ? 15000 : 500)), inspection_due: m?.inspection_due ?? "", vin: m?.vin ?? "", user_ids: m?.user_ids ?? [] };
  const [open, setOpen] = useState(!!m);
  const [f, setF] = useState(init);
  const nav = useNavigate();
  const [sure, setSure] = useState(false);
  // Only the office, mechanics and developers may remove; it is hidden, not erased, so the history stays.
  const canRemove = !!m && !!me && (me.role === "boss" || me.role === "mechanic" || !!me.is_dev);
  const change = async (patch: Partial<Machine>, okKey: string, to: string) => {
    const { data, error } = await sb.from("machines").update(patch).eq("id", m!.id).select("id");
    if (error || !data?.length) return toast(t("error") + (error ? " (" + error.message + ")" : ""));
    toast("✓ " + t(okKey));
    reload();
    onDone?.();
    nav(to);
  };
  const extra = m && (
    <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px dashed var(--line)" }}>
      <button className="btn ghost" onClick={() => change(car ? { kind: "excav", service_every: 500 } : { kind: "car", service_every: 15000 }, "moved", "/machines/" + m.id)}>⇄ {t(car ? "moveToMachines" : "moveToCars")}</button>
      {canRemove && (sure ? (
        <>
          <p className="note">{t(car ? "removeCarSure" : "removeSure")}</p>
          <button className="btn red" onClick={() => change({ active: false }, "removed", car ? "/cars" : "/machines")}>🗑 {t("removeYes")}</button>
          <button className="linkbtn" onClick={() => setSure(false)}>{t("cancel")}</button>
        </>
      ) : <button className="btn ghost" style={{ color: "var(--red)" }} onClick={() => setSure(true)}>🗑 {t(car ? "removeCar" : "removeMachine")}</button>)}
    </div>
  );
  const save = async () => {
    const h = +f.hours || 0;
    // Database columns are whole numbers up to about 2 billion; no machine or car gets near 5 million.
    if (h < 0 || h > 5_000_000 || +f.service_every < 0 || +f.service_every > 5_000_000) return toast(t("tooBig"));
    const row = { name: f.name.trim(), type: f.type.trim() || null, serial: f.serial.trim() || null, kind: f.kind, hours: h, service_every: +f.service_every || (car ? 15000 : 500), ...(car ? { inspection_due: f.inspection_due || null, vin: f.vin.replace(/\s+/g, "").toUpperCase() || null } : {}) };
    const res = m
      ? await sb.from("machines").update(row).eq("id", m.id)
      // code is an internal id now; people see brand + model
      : await sb.from("machines").insert({ ...row, company_id: me!.company_id, last_service_hours: h, code: (car ? "C-" : "M-") + crypto.randomUUID().slice(0, 8).toUpperCase() }).select("id").single();
    let error = res.error;
    // Car users live in their own table: add the newly ticked, remove the unticked.
    const mid = m?.id ?? (res.data as { id: string } | null)?.id;
    if (!error && car && mid) {
      const was = m?.user_ids ?? [], add = f.user_ids.filter((u) => !was.includes(u)), del = was.filter((u) => !f.user_ids.includes(u));
      if (add.length) error = (await sb.from("car_users").insert(add.map((user_id) => ({ machine_id: mid, user_id, company_id: me!.company_id })))).error;
      if (!error && del.length) error = (await sb.from("car_users").delete().eq("machine_id", mid).in("user_id", del)).error;
    }
    toast(error ? t("error") + " (" + (/machines_kind_check|inspection_due|car_users|created_by|vin/.test(error.message) ? t("carsNotSetUp") : error.message) + ")" : "✓ " + t(m ? "saved2" : "added"));
    if (!error) { if (!m) { setF(init); setOpen(false); } reload(); onDone?.(); }
  };
  const inp = (k: "name" | "type" | "serial" | "vin" | "hours" | "service_every", label: string, ph = "", num = false) => (
    <><label className="f" htmlFor={"m-" + k}>{label}</label><input type="text" inputMode={num ? "numeric" : undefined} id={"m-" + k} placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></>
  );
  const addL = car ? "addCar" : "addMachine", editL = car ? "editCar" : "editMachine";
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>+ {t(addL)}</button>;
  if (car) return (
    <div className="card">
      <b>{t(m ? editL : addL)}</b>
      {inp("name", t("brand"), "Toyota")}
      {inp("type", t("model"), "Hilux")}
      {inp("serial", t("plate"), "ABC-123")}
      {inp("vin", t("vin"), "JTEBU3FJ…")}
      {inp("hours", t("odometer"), "", true)}
      {inp("service_every", t("serviceEveryKm"), "15000", true)}
      <label className="f" htmlFor="m-insp">{t("inspectionDue")}</label>
      <input type="date" id="m-insp" value={f.inspection_due} onChange={(e) => setF({ ...f, inspection_due: e.target.value })} />
      <label className="f" htmlFor="m-drv">{t("driver")}</label>
      <div className="chips" id="m-drv" role="group" aria-label={t("driver")}>
        {people.map((p) => {
          const on = f.user_ids.includes(p.id);
          return <button type="button" key={p.id} className={"chip" + (on ? " on" : "")} aria-pressed={on} onClick={() => setF({ ...f, user_ids: on ? f.user_ids.filter((x) => x !== p.id) : [...f.user_ids, p.id] })}>{on ? "✓ " : ""}{p.full_name}</button>;
        })}
      </div>
      <button className="btn dark" disabled={!f.name.trim()} onClick={save}>{t(m ? "saveBtn" : addL)}</button>
      <button className="linkbtn" style={{ marginTop: 8 }} onClick={() => (m ? onDone?.() : setOpen(false))}>{t("cancel")}</button>
      {extra}
    </div>
  );
  return (
    <div className="card">
      <b>{t(m ? "editMachine" : "addMachine")}</b>
      {inp("name", t("brand"), "Volvo")}
      {inp("type", t("model"), "EC700")}
      {inp("serial", t("serial"))}
      <label className="f" htmlFor="m-kind">{t("kindL")}</label>
      <select id="m-kind" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Machine["kind"] })}><option value="excav">{t("k_excav")}</option><option value="loader">{t("k_loader")}</option><option value="robot">{t("k_robot")}</option><option value="tool">{t("k_tool")}</option></select>
      {inp("hours", t("hoursMeter"), "", true)}
      {inp("service_every", t("serviceEvery"), "500", true)}
      <button className="btn dark" disabled={!f.name.trim()} onClick={save}>{t(m ? "saveBtn" : "addMachine")}</button>
      <button className="linkbtn" style={{ marginTop: 8 }} onClick={() => (m ? onDone?.() : setOpen(false))}>{t("cancel")}</button>
      {extra}
    </div>
  );
}

/** Days until a date (negative = past), or null. */
export const daysTo = (d?: string | null) => (d ? Math.round((new Date(d + "T12:00:00").getTime() - Date.now()) / 864e5) : null);

export function Machines({ cars }: { cars?: boolean }) {
  const { t, lang, machines, issues, person } = useApp();
  const list = machines.filter((m) => isCar(m) === !!cars);
  const names = (m: Machine) => (m.user_ids ?? []).map((u) => person(u)?.full_name).filter(Boolean).join(", ");
  const u = cars ? "km" : "h", warnAt = cars ? 1500 : 60;
  return (
    <>
      <h1>{t(cars ? "cars" : "machines")}</h1>
      <p className="sub">{t(cars ? "carSub" : "mSub")}</p>
      <div className="list">
        {cars && list.length === 0 && <p className="sub">{t("noCars")}</p>}
        {list.map((m) => {
          const st = machineStatus(issues, m.id), left = m.last_service_hours + m.service_every - m.hours;
          const insp = daysTo(m.inspection_due);
          return (
            <Link key={m.id} className="card row" to={`/machines/${m.id}`}>
              <span className="mico"><Icon name={m.kind} /></span>
              <div className="grow">
                <b>{mLabel(m)}</b>{m.serial && <small>{cars ? "" : t("serial") + " "}{m.serial}</small>}<br />
                <small>{fmt(m.hours, lang)} {u}{left < 0 ? <span style={{ color: "var(--red)" }}> · {t("nextService")} {t("overdue")}</span> : left < warnAt ? ` · 🔧 ${fmt(left, lang)} ${u} ${t("left")}` : ""}</small>
                {cars && <><br /><small>👤 {names(m) || t("noDriver")}</small></>}
                {insp !== null && insp <= 30 && <><br /><small style={{ color: insp < 0 ? "var(--red)" : "var(--warn)" }}>{t("inspection")} {insp < 0 ? t("overdue") : `${insp} ${t("days")}`}</small></>}
              </div>
              <Pill cls={st}>{t(ST_LABEL[st])}</Pill>
            </Link>
          );
        })}
      </div>
      <div style={{ marginTop: 12 }}><MachineForm car={cars} /></div>
    </>
  );
}

export function IssueCard({ i, showMachine }: { i: Issue; showMachine?: boolean }) {
  const { t, me, person, machine, toast, reload } = useApp();
  const [fixing, setFixing] = useState(false);
  const [note, setNote] = useState("");
  const [toMem, setToMem] = useState(true);
  const nav = useNavigate();
  const m = machine(i.machine_id);
  const canFix = me!.role !== "worker";
  const take = async () => {
    await sb.from("issues").update({ status: "progress", taken_by: me!.id }).eq("id", i.id);
    reload();
  };
  const fix = async () => {
    const n = note.trim() || "—";
    const { error } = await sb.from("issues").update({ status: "fixed", fixed_by: me!.id, fixed_at: new Date().toISOString(), fix_note: n }).eq("id", i.id);
    if (error) return toast(t("error"));
    if (toMem && n !== "—") await sb.from("machine_notes").insert({ company_id: me!.company_id, machine_id: i.machine_id, author_id: me!.id, source: "fix", text: `${i.text.slice(0, 80)} → ${n}` });
    toast("✓ " + t("is_fixed"));
    setFixing(false);
    reload();
  };
  return (
    <div className="card iss" id={"i-" + i.id}>
      <div className="top2">
        <div>
          {showMachine && m && <><b>{mLabel(m)}</b><br /></>}
          <small style={{ color: "var(--mut)" }}>{t("reportedBy")} {person(i.reported_by)?.full_name} · {new Date(i.created_at).toLocaleString("fi", { dateStyle: "short", timeStyle: "short" })}</small>
        </div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <Pill cls={i.severity}>{t("sev_" + i.severity)}</Pill>
          <Pill cls={i.status}>{t("is_" + i.status)}</Pill>
        </div>
      </div>
      <p>{i.text}</p>
      {i.photo_path && <Photo path={i.photo_path} />}
      {i.status === "fixed" && (
        <div className="fix"><b>{t("fixedBy")} {person(i.fixed_by)?.full_name}</b> · {i.fixed_at && new Date(i.fixed_at).toLocaleDateString("fi")}<br />{i.fix_note}</div>
      )}
      {i.status !== "fixed" && canFix && (fixing ? (
        <div>
          <label className="f" htmlFor={"fx" + i.id}>{t("fixNote")}</label>
          <textarea id={"fx" + i.id} placeholder={t("fixPh")} value={note} onChange={(e) => setNote(e.target.value)} />
          <label className="switch"><input type="checkbox" checked={toMem} onChange={(e) => setToMem(e.target.checked)} />{t("toMemory")}</label>
          <button className="btn" onClick={fix}>{t("markFixed")}</button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {i.status === "open" && <button className="btn sm dark" onClick={take}>{t("take")}</button>}
          <button className="btn sm" onClick={() => setFixing(true)}>{t("markFixed")}</button>
        </div>
      ))}
      {i.status !== "fixed" && AI_ON && (
        <button className="btn sm ghost" onClick={() => nav(`/machines/${i.machine_id}?ask=${encodeURIComponent(i.text)}#ai`)}>
          <Icon name="ai" style={{ width: 18, height: 18, verticalAlign: -3, marginRight: 6 }} />{t("askAbout")}
        </button>
      )}
    </div>
  );
}

export function MachineDetail() {
  const { id } = useParams();
  const { t, lang, me, machine, issues, person, toast, reload } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const m = machine(id!);
  const [editing, setEditing] = useState(false);
  const [nextEd, setNextEd] = useState<string | null>(null);
  const [inspEd, setInspEd] = useState<string | null>(null);
  const [hours, setHours] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [chat, setChat] = useState<AiMsg[]>([]);
  const [q, setQ] = useState(() => new URLSearchParams(loc.search).get("ask") ?? "");
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const aiRef = useRef<HTMLHeadingElement>(null);

  const load = () => {
    sb.from("machine_notes").select("*").eq("machine_id", id!).order("created_at", { ascending: false }).then(({ data }) => setNotes(data ?? []));
    sb.from("ai_messages").select("*").eq("machine_id", id!).order("created_at").limit(40).then(({ data }) => setChat(data ?? []));
  };
  useEffect(load, [id]);
  useEffect(() => { setHours(m ? String(m.hours) : ""); }, [m?.hours]); // eslint-disable-line
  useEffect(() => {
    if (loc.hash) setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ block: "start" }), 300);
  }, [loc.hash]);
  if (!m) return null;

  const st = machineStatus(issues, m.id), next = m.last_service_hours + m.service_every, left = next - m.hours;
  const car = isCar(m), u = car ? "km" : "h", insp = daysTo(m.inspection_due), can = canEditCar(m, me);
  const users = (m.user_ids ?? []).map((x) => person(x)?.full_name).filter(Boolean).join(", ");
  const serviceDone = async () => {
    const { error } = await sb.from("machines").update({ last_service_hours: m.hours, last_service_date: new Date().toISOString().slice(0, 10) }).eq("id", m.id);
    if (error) return toast(t("error") + " " + error.message);
    await sb.from("machine_notes").insert({ company_id: me!.company_id, machine_id: m.id, author_id: me!.id, source: "fix", text: `${t("serviceDone")}: ${fmt(m.hours, lang)} ${u}` });
    toast("✓ " + t("serviceDoneOk"));
    reload(); load();
  };
  const open = issues.filter((i) => i.machine_id === m.id && i.status !== "fixed");
  const fixed = issues.filter((i) => i.machine_id === m.id && i.status === "fixed");

  // Set the km / hours of the next service directly; the interval stays the same.
  const saveNext = async () => {
    const v = Math.round(+(nextEd ?? ""));
    if (!(v > 0) || v > 5_000_000) return toast(t("tooBig"));
    const { error } = await sb.from("machines").update({ last_service_hours: v - m.service_every }).eq("id", m.id);
    if (error) return toast(t("error") + " (" + error.message + ")");
    toast(`✓ ${t("nextService")} ${fmt(v, lang)} ${u}`);
    setNextEd(null);
    reload();
  };
  const saveInsp = async () => {
    const { error } = await sb.from("machines").update({ inspection_due: inspEd || null }).eq("id", m.id);
    if (error) return toast(t("error") + " (" + error.message + ")");
    toast("✓ " + t("saved2"));
    setInspEd(null);
    reload();
  };
  const saveHours = async () => {
    const v = Math.round(+hours);
    if (!(v > 0)) return;
    const { error } = await sb.from("machines").update({ hours: v }).eq("id", m.id);
    if (error) return toast(t("error"));
    toast(`✓ ${fmt(v, lang)} ${u}`);
    reload();
  };
  const ask = async () => {
    if (!q.trim() || busy) return;
    setBusy(true);
    setChat((c) => [...c, { id: "tmp", machine_id: m.id, author_id: me!.id, role: "user", content: q.trim(), created_at: new Date().toISOString() }]);
    try {
      await fn("ai-assistant", { machine_id: m.id, question: q.trim(), lang, ...(img ? { image_base64: await blobToBase64(img.blob), image_type: "image/jpeg" } : {}) });
      setQ("");
      setImg(null);
    } catch {
      toast(t("aiErr"));
    }
    load();
    setBusy(false);
  };
  const saveAi = async (a: AiMsg, n: number) => {
    const question = chat[n - 1]?.role === "user" ? chat[n - 1].content.slice(0, 80) + " → " : "";
    await sb.from("machine_notes").insert({ company_id: me!.company_id, machine_id: m.id, author_id: me!.id, source: "ai", text: "AI: " + question + a.content.slice(0, 500) });
    toast("✓ " + t("aiSaved"));
    load();
  };
  const addNote = async () => {
    if (!note.trim()) return;
    await sb.from("machine_notes").insert({ company_id: me!.company_id, machine_id: m.id, author_id: me!.id, text: note.trim() });
    setNote("");
    load();
  };

  return (
    <>
      <Back onClick={() => nav(car ? "/cars" : "/machines")} />
      <div className="mhead">
        <span className="mico" style={{ width: 64, height: 64 }}><Icon name={m.kind} /></span>
        <div style={{ flex: 1 }}>{m.serial && <small>{car ? t("plate") : t("serial")} {m.serial}</small>}<h1>{mLabel(m)}</h1><Pill cls={st}>{t(ST_LABEL[st])}</Pill></div>
      </div>
      {!can ? <p className="note" style={{ marginTop: 6 }}>🔒 {t("carLocked")}</p> : editing ? <div style={{ marginTop: 10 }}><MachineForm m={m} onDone={() => setEditing(false)} /></div> : <button className="linkbtn" style={{ marginTop: 6 }} onClick={() => setEditing(true)}>✎ {t(car ? "editCar" : "editMachine")}</button>}
      <div className="card" style={{ marginTop: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10, flexWrap: "wrap" }}>
          <div><small style={{ color: "var(--mut)" }}>{t(car ? "odometer" : "hoursMeter")}</small><div className="meter">{fmt(m.hours, lang)} {u}</div></div>
          <div style={{ textAlign: "right" }}>
            {can ? <button className="linkbtn" style={{ color: "var(--mut)", fontSize: 13, padding: 0 }} onClick={() => setNextEd(String(next))}>{t("nextService")} {fmt(next, lang)} {u} ✎</button> : <small style={{ color: "var(--mut)" }}>{t("nextService")} {fmt(next, lang)} {u}</small>}<br />
            <b style={{ color: left < 0 ? "var(--red)" : "inherit" }}>{left < 0 ? `${fmt(-left, lang)} ${u} ${t("overdue")}` : `${fmt(left, lang)} ${u} ${t("left")}`}</b>
          </div>
        </div>
        {nextEd !== null && (
          <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "flex-end" }}>
            <div style={{ flex: 1 }}><label className="f" htmlFor="mnext" style={{ marginTop: 0 }}>{t("nextService")} ({u})</label><input type="number" id="mnext" inputMode="numeric" value={nextEd} onChange={(e) => setNextEd(e.target.value)} autoFocus /></div>
            <button className="btn sm dark" style={{ margin: 0, minHeight: 46 }} onClick={saveNext}>OK</button>
            <button className="btn sm ghost" style={{ margin: 0, minHeight: 46, width: "auto" }} onClick={() => setNextEd(null)}>×</button>
          </div>
        )}
        <div className="bar"><i className={left < 0 ? "r" : "c"} style={{ width: `${Math.min(100, Math.max(0, ((m.hours - m.last_service_hours) / m.service_every) * 100))}%` }} /></div>
        {can && <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "flex-end" }}>
          <div style={{ flex: 1 }}><label className="f" htmlFor="mh" style={{ marginTop: 0 }}>{t(car ? "updKm" : "updHours")}</label><input type="number" id="mh" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value)} /></div>
          <button className="btn sm dark" style={{ margin: 0, minHeight: 46 }} onClick={saveHours}>OK</button>
        </div>}
        {car && m.vin && <p style={{ margin: "12px 0 0" }}>{t("vin")}: <b style={{ fontFamily: "ui-monospace, monospace", userSelect: "all", wordBreak: "break-all" }}>{m.vin}</b></p>}
        {car && <p style={{ margin: "12px 0 0" }}>{t("driver")}: <b>{users || t("noDriver")}</b></p>}
        {car && inspEd === null && <p style={{ margin: "12px 0 0" }}>{t("inspectionDue")}: <button className="linkbtn" style={{ padding: 0, fontSize: "inherit" }} disabled={!can} onClick={() => setInspEd(m.inspection_due ?? "")}><b style={{ color: insp !== null && insp < 0 ? "var(--red)" : insp !== null && insp <= 30 ? "var(--warn)" : "inherit" }}>{m.inspection_due ? new Date(m.inspection_due + "T12:00:00").toLocaleDateString(lang) : "—"}</b>{can && " ✎"}</button></p>}
        {car && inspEd !== null && (
          <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "flex-end" }}>
            <div style={{ flex: 1 }}><label className="f" htmlFor="minsp" style={{ marginTop: 0 }}>{t("inspectionDue")}</label><input type="date" id="minsp" value={inspEd} onChange={(e) => setInspEd(e.target.value)} /></div>
            <button className="btn sm dark" style={{ margin: 0, minHeight: 46 }} onClick={saveInsp}>OK</button>
            <button className="btn sm ghost" style={{ margin: 0, minHeight: 46, width: "auto" }} onClick={() => setInspEd(null)}>×</button>
          </div>
        )}
        {can && <button className="btn sm ghost" onClick={serviceDone}>🔧 {t("serviceDone")}</button>}
        <p className="note">{m.last_service_date ? `${t("lastService")}: ${new Date(m.last_service_date + "T12:00:00").toLocaleDateString(lang)} · ${fmt(m.last_service_hours, lang)} ${u}` : car ? "" : `${t("serial")} ${m.serial ?? "–"} · ${t("year")} ${m.year ?? "–"}`}</p>
      </div>
      <Link className="btn" to={`/report?m=${m.id}`}>{t("reportIssue")}</Link>

      <h2>{t("openIssuesH")}</h2>
      {open.length ? <div className="list">{open.map((i) => <IssueCard key={i.id} i={i} />)}</div> : <p className="sub">✓ {t("noIssues")}</p>}

      <h2 id="ai" ref={aiRef}>{t("askAI")}{!AI_ON && <small className="indev">{t("inDev")}</small>}</h2>
      <p className="sub">{t("aiSub")}</p>
      {AI_ON && <>
      <div className="chat">
        {chat.map((c, n) => (
          <div key={c.id + n} style={{ display: "grid" }}>
            <div className={"bub " + (c.role === "user" ? "u" : "a")}>
              {c.role === "user" && <small style={{ opacity: 0.7, display: "block" }}>{person(c.author_id)?.full_name}</small>}
              {c.content}
            </div>
            {c.role === "assistant" && <button className="linkbtn" style={{ justifySelf: "start" }} onClick={() => saveAi(c, n)}>+ {t("aiSave")}</button>}
          </div>
        ))}
        {busy && <div className="bub a">{t("aiThinking")}</div>}
      </div>
      {img && <div className="thumb"><img src={img.url} alt="" /><button onClick={() => setImg(null)} aria-label="x">×</button></div>}
      <div className="ask">
        <label className="ibtn" title={t("photo")}>
          <Icon name="cam" />
          <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const blob = await shrink(f); setImg({ blob, url: URL.createObjectURL(blob) }); } }} />
        </label>
        <textarea placeholder={t("aiPh")} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn dark" disabled={busy || !q.trim()} onClick={ask}>{t("aiSend")}</button>
      </div>
      </>}

      <h2>{t("memory")}</h2>
      <p className="sub">{t("memSub")}</p>
      <div className="mem">{notes.map((n) => <div key={n.id}>{n.text}<small>{person(n.author_id)?.full_name} · {new Date(n.created_at).toLocaleDateString("fi")}</small></div>)}</div>
      <div className="ask">
        <textarea placeholder={t("notePh")} value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn" onClick={addNote}>{t("addNote")}</button>
      </div>
      {fixed.length > 0 && (<><h2>{t("history")}</h2><div className="list">{fixed.map((i) => <IssueCard key={i.id} i={i} />)}</div></>)}
    </>
  );
}

export function Issues() {
  const { t, issues } = useApp();
  const [f, setF] = useState<"active" | "fixed" | "all">("active");
  const list = issues.filter((i) => f === "all" || (f === "active" ? i.status !== "fixed" : i.status === "fixed"));
  return (
    <>
      <h1>{t("issues")}</h1>
      <div className="seg">
        {(["active", "fixed", "all"] as const).map((x) => (
          <button key={x} className={"chip" + (f === x ? " on" : "")} onClick={() => setF(x)}>{x === "active" ? t("openIss") : x === "fixed" ? t("is_fixed") : t("all")}</button>
        ))}
      </div>
      <div className="list">{list.length ? list.map((i) => <IssueLink key={i.id} id={i.id} />) : <p className="sub">{t("noIssues")}</p>}</div>
    </>
  );
}

export function NewIssue() {
  const { t, me, machines, toast, reload } = useApp();
  const nav = useNavigate();
  const [mid, setMid] = useState(() => new URLSearchParams(location.search).get("m") || machines[0]?.id || "");
  const [text, setText] = useState("");
  const [sev, setSev] = useState<"ok" | "lim" | "stop">("lim");
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const photo_path = img ? await uploadPhoto(me!.company_id, img.blob) : null;
      const { error } = await sb.from("issues").insert({ company_id: me!.company_id, machine_id: mid, reported_by: me!.id, text: text.trim(), severity: sev, photo_path });
      if (error) throw error;
      toast("✓ " + t("issueSent"));
      reload();
      nav(`/machines/${mid}`);
    } catch {
      toast(t("error"));
    }
    setBusy(false);
  };
  return (
    <>
      <Back onClick={() => nav(-1)} />
      <h1>{t("issueH")}</h1>
      <div className="card">
        <label className="f" htmlFor="ni-m" style={{ marginTop: 0 }}>{t("machine")}</label>
        <select id="ni-m" value={mid} onChange={(e) => setMid(e.target.value)}>{machines.map((m) => <option key={m.id} value={m.id}>{mLabel(m)}</option>)}</select>
        <label className="f" htmlFor="ni-t">{t("whatWrong")}</label>
        <textarea id="ni-t" placeholder={t("whatPh")} value={text} onChange={(e) => setText(e.target.value)} />
        <label className="f">{t("sev")}</label>
        <div className="chips">
          {(["ok", "lim", "stop"] as const).map((s) => <button key={s} className={`chip ${sev === s ? "on" : ""} ${s === "stop" ? "red" : ""}`} onClick={() => setSev(s)}>{t("sev_" + s)}</button>)}
        </div>
        <label className="f">{t("photo")}</label>
        {img ? (
          <div className="thumb"><img src={img.url} alt="" /><button onClick={() => setImg(null)} aria-label="x">×</button></div>
        ) : (
          <label className="btn ghost sm" style={{ display: "inline-flex", gap: 8, alignItems: "center", cursor: "pointer" }}>
            <Icon name="cam" style={{ width: 20, height: 20 }} />{t("addPhoto")}
            <input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const blob = await shrink(f); setImg({ blob, url: URL.createObjectURL(blob) }); } }} />
          </label>
        )}
        <button className="btn dark" disabled={busy || text.trim().length < 3 || !mid} onClick={send}>{busy ? t("sending") : t("send")}</button>
      </div>
    </>
  );
}
