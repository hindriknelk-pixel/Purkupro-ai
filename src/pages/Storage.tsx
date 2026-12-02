import { useCallback, useEffect, useState } from "react";
import { useApp } from "../store";
import { sb } from "../lib/supabase";

export type StockItem = { id: string; name: string; unit: Unit; qty: number | null; min_qty: number; sort: number; active: boolean; updated_at: string };
type Move = { id: string; item_id: string; user_id: string; kind: Kind; amount: number; qty_after: number | null; machine_id: string | null; note: string | null; created_at: string };
type Unit = "l" | "can" | "tube" | "pcs" | "kg" | "bucket";
type Kind = "take" | "add" | "count";
const UNITS: Unit[] = ["l", "can", "tube", "pcs", "kg", "bucket"];

const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });
const when = (s: string) => new Date(s).toLocaleString(undefined, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
export const isLow = (i: StockItem) => i.qty !== null && (i.qty <= 0 || (i.min_qty > 0 && i.qty <= i.min_qty));
const keeperRole = (r: string) => r === "mechanic" || r === "boss";

/** Items that need ordering, for the badge on the Storage tab (mechanic and office only). */
export function useLowStock() {
  const { me, online } = useApp();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!online || !keeperRole(me!.role)) return;
    const load = () => sb.from("stock_items").select("*").eq("active", true).then(({ data }) => setN(((data as StockItem[]) ?? []).filter(isLow).length));
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [online, me]);
  return n;
}

/** Workshop storage: fluids, grease and other supplies. */
export function Storage() {
  const { t, me, people, machines, toast, online } = useApp();
  const [items, setItems] = useState<StockItem[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [open, setOpen] = useState<{ item: StockItem; kind: Kind } | null>(null);
  const [edit, setEdit] = useState<StockItem | "new" | null>(null);
  const keeper = keeperRole(me!.role);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      sb.from("stock_items").select("*").eq("active", true).order("sort").order("name"),
      sb.from("stock_moves").select("*").order("created_at", { ascending: false }).limit(40),
    ]);
    if (a.data) setItems(a.data as StockItem[]);
    if (b.data) setMoves(b.data as Move[]);
  }, []);
  useEffect(() => { if (online) load(); }, [online, load]);

  const unit = (u: Unit, n?: number | null) => (u === "l" ? "l" : t(n === 1 ? "u1_" + u : "u_" + u));
  const low = items.filter(isLow);
  const itemName = (id: string) => { const i = items.find((x) => x.id === id); return i ? `${i.name} (${unit(i.unit)})` : "?"; };
  const person = (id: string) => people.find((p) => p.id === id)?.full_name ?? "?";

  return (
    <>
      <h1>{t("storage")}</h1>
      <p className="sub">{keeper ? t("stSubKeeper") : t("stSub")}</p>
      {!online && <div className="status bad" style={{ display: "block", marginBottom: 12 }}>{t("stOffline")}</div>}

      {low.length > 0 && (
        <div className="card" style={{ borderColor: "var(--red)", borderWidth: 2, marginBottom: 12 }}>
          <b style={{ color: "var(--red)" }}>{t("stOrder")} ({low.length})</b>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {low.map((i) => <li key={i.id}>{i.name}: {num(i.qty ?? 0)} {unit(i.unit, i.qty)}{i.min_qty > 0 && <small style={{ color: "var(--mut)" }}> · {t("stMin")} {num(i.min_qty)}</small>}</li>)}
          </ul>
        </div>
      )}

      <div className="list">
        {items.length === 0 && online && <p className="sub">{t("stEmpty")}</p>}
        {items.map((i) => (
          <div key={i.id} className="card stock">
            <div className="stock-top">
              <div style={{ minWidth: 0 }}>
                <b>{i.name}</b>
                <small>{i.qty === null ? t("stNotCounted") : isLow(i) ? (i.qty <= 0 ? t("stOut") : t("stLow")) : t("stOk")}{i.min_qty > 0 && ` · ${t("stMin")} ${num(i.min_qty)}`}</small>
              </div>
              <div className={"stock-qty" + (isLow(i) ? " low" : i.qty === null ? " none" : "")}>
                {i.qty === null ? "–" : num(i.qty)}<small>{unit(i.unit, i.qty)}</small>
              </div>
            </div>
            <div className="stock-acts">
              <button className="btn sm" disabled={!online} onClick={() => setOpen({ item: i, kind: "take" })}>{t("stTake")}</button>
              {keeper && <button className="btn sm ghost" disabled={!online} onClick={() => setOpen({ item: i, kind: "add" })}>+ {t("stAdd")}</button>}
              {keeper && <button className="btn sm ghost" disabled={!online} onClick={() => setOpen({ item: i, kind: "count" })}>{t("stCount")}</button>}
              {keeper && <button className="btn sm ghost" disabled={!online} onClick={() => setEdit(i)} aria-label={t("editSite")}>✎</button>}
            </div>
          </div>
        ))}
      </div>
      {keeper && <button className="btn ghost" disabled={!online} onClick={() => setEdit("new")}>+ {t("stNew")}</button>}

      <h2>{t("stHistory")}</h2>
      <div className="list">
        {moves.length === 0 && <p className="sub">{t("stNoHistory")}</p>}
        {moves.map((m) => {
          const i = items.find((x) => x.id === m.item_id);
          const u = i ? unit(i.unit, m.amount) : "";
          const mach = m.machine_id ? machines.find((x) => x.id === m.machine_id) : null;
          return (
            <div key={m.id} className="card" style={{ padding: "10px 14px" }}>
              <small style={{ color: "var(--mut)" }}>{when(m.created_at)} · {person(m.user_id)}</small>
              <div>
                <b style={{ color: m.kind === "take" ? "var(--red)" : m.kind === "add" ? "var(--ok)" : "var(--ink)" }}>
                  {m.kind === "take" ? "−" : m.kind === "add" ? "+" : "= "}{num(m.amount)} {u}
                </b>{" "}
                {itemName(m.item_id)}
                {m.kind === "count" && <small style={{ color: "var(--mut)" }}> · {t("stCounted")}</small>}
              </div>
              {(mach || m.note) && <small style={{ color: "var(--mut)" }}>{mach ? `${mach.code} ${mach.name}` : ""}{mach && m.note ? " · " : ""}{m.note}</small>}
            </div>
          );
        })}
      </div>

      {open && <MoveSheet item={open.item} kind={open.kind} unit={unit} onClose={() => setOpen(null)} onDone={(after) => { toast("✓ " + t("stDone") + " " + num(after) + " " + unit(open.item.unit, after)); setOpen(null); load(); }} />}
      {edit && <EditSheet item={edit === "new" ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); }} />}
    </>
  );
}

function MoveSheet({ item, kind, unit, onClose, onDone }: { item: StockItem; kind: Kind; unit: (u: Unit, n?: number | null) => string; onClose: () => void; onDone: (after: number) => void }) {
  const { t, me, machines, toast } = useApp();
  const [amount, setAmount] = useState(kind === "count" ? (item.qty === null ? "" : String(item.qty)) : "1");
  const [machine, setMachine] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const n = Number(amount.replace(",", "."));
  const ok = amount.trim() !== "" && isFinite(n) && (kind === "count" ? n >= 0 : n > 0);
  const quick = item.unit === "l" ? [1, 5, 10, 20] : [1, 2, 5, 10];
  const title = kind === "take" ? t("stTake") : kind === "add" ? t("stAdd") : t("stCount");
  const save = async () => {
    setBusy(true);
    const { data, error } = await sb.rpc("stock_move", { item: item.id, kind, amount: n, machine: machine || null, note: note.trim() || null });
    setBusy(false);
    if (error) return toast(t("error") + " " + error.message);
    onDone(Number(data));
  };
  return (
    <div className="sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <h2 style={{ marginTop: 0 }}>{title}: {item.name}</h2>
        <p className="sub">{t("stNow")}: {item.qty === null ? t("stNotCounted") : `${num(item.qty)} ${unit(item.unit, item.qty)}`}</p>
        <label className="f" htmlFor="st-amt">{kind === "count" ? t("stCountQ") : t("stAmount")} ({unit(item.unit, 2)})</label>
        <div className="stepper">
          <button type="button" onClick={() => setAmount(String(Math.max(0, (isFinite(n) ? n : 0) - 1)))} aria-label="−">−</button>
          <input id="st-amt" type="text" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button type="button" onClick={() => setAmount(String((isFinite(n) ? n : 0) + 1))} aria-label="+">+</button>
        </div>
        {kind !== "count" && (
          <div className="chips" style={{ marginTop: 8 }}>
            {quick.map((q) => <button key={q} type="button" className={"chip" + (n === q ? " on" : "")} onClick={() => setAmount(String(q))}>{q}</button>)}
          </div>
        )}
        {kind === "take" && me!.role !== "boss" && machines.length > 0 && (
          <>
            <label className="f" htmlFor="st-m">{t("stFor")}</label>
            <select id="st-m" value={machine} onChange={(e) => setMachine(e.target.value)}>
              <option value="">–</option>
              {machines.map((m) => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}
            </select>
          </>
        )}
        <label className="f" htmlFor="st-n">{t("stNote")}</label>
        <input id="st-n" type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "add" ? t("stNoteAdd") : ""} />
        <button className="btn dark" disabled={!ok || busy} onClick={save}>{busy ? t("sending") : title}</button>
        <button className="btn ghost" onClick={onClose}>{t("cancel")}</button>
      </div>
    </div>
  );
}

function EditSheet({ item, onClose, onDone }: { item: StockItem | null; onClose: () => void; onDone: () => void }) {
  const { t, toast } = useApp();
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState<Unit>(item?.unit ?? "l");
  const [min, setMin] = useState(item ? String(item.min_qty) : "");
  const [busy, setBusy] = useState(false);
  const minN = Number((min || "0").replace(",", "."));
  const save = async (remove?: boolean) => {
    setBusy(true);
    const row = { name: name.trim(), unit, min_qty: isFinite(minN) && minN > 0 ? minN : 0 };
    const { error } = item
      ? await sb.from("stock_items").update(remove ? { active: false } : row).eq("id", item.id)
      : await sb.from("stock_items").insert(row);
    setBusy(false);
    if (error) return toast(t("error") + " " + error.message);
    toast("✓ " + t("saved2"));
    onDone();
  };
  return (
    <div className="sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div>
        <h2 style={{ marginTop: 0 }}>{item ? item.name : t("stNew")}</h2>
        <label className="f" htmlFor="si-n">{t("name")}</label>
        <input id="si-n" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("stNamePh")} />
        <label className="f">{t("stUnit")}</label>
        <div className="chips">
          {UNITS.map((u) => <button key={u} type="button" className={"chip" + (unit === u ? " on" : "")} onClick={() => setUnit(u)}>{u === "l" ? t("u_liters") : t("u_" + u)}</button>)}
        </div>
        <label className="f" htmlFor="si-min">{t("stMinQ")}</label>
        <input id="si-min" type="text" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="0" />
        <p className="note">{t("stMinHint")}</p>
        <button className="btn dark" disabled={busy || !name.trim() || !isFinite(minN)} onClick={() => save()}>{t("saveBtn")}</button>
        {item && <button className="btn ghost" disabled={busy} onClick={() => save(true)} style={{ color: "var(--red)" }}>{t("stRemove")}</button>}
        <button className="btn ghost" onClick={onClose}>{t("cancel")}</button>
      </div>
    </div>
  );
}
