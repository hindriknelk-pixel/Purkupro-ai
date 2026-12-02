import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Back, Icon, Photo } from "../components";
import { useApp } from "../store";
import { sb, uploadPhoto } from "../lib/supabase";
import { shrink } from "../lib/util";

type Bug = { id: string; user_id: string; page: string | null; text: string; photo_path: string | null; device: string | null; app_role: string | null; status: "open" | "fixed" | "wontfix"; note: string | null; created_at: string };

const when = (s: string) => new Date(s).toLocaleString(undefined, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** "Report a problem": anyone can send what they noticed. The developer and office see all reports. */
export function Bugs() {
  const { t, me, people, toast, online } = useApp();
  const [qs] = useSearchParams();
  const nav = useNavigate();
  const from = qs.get("from") || "";
  const [text, setText] = useState("");
  const [img, setImg] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<Bug[]>([]);
  const [show, setShow] = useState<"open" | "all">("open");
  const seesAll = !!me!.is_dev || me!.role === "boss";
  const load = () => sb.from("bug_reports").select("*").order("created_at", { ascending: false }).limit(200).then(({ data }) => setList((data as Bug[]) ?? []));
  useEffect(() => { if (online) load(); }, [online]); // eslint-disable-line

  const send = async () => {
    setBusy(true);
    try {
      const photo_path = img ? await uploadPhoto(me!.company_id, img.blob) : null;
      const { error } = await sb.from("bug_reports").insert({ page: from || null, text: text.trim(), photo_path, device: navigator.userAgent.slice(0, 300), app_role: me!.role });
      if (error) throw error;
      toast("✓ " + t("bugThanks"));
      setText(""); setImg(null); load();
    } catch (e) {
      toast(t("error") + " " + ((e as Error).message || ""));
    } finally {
      setBusy(false);
    }
  };
  const setStatus = async (b: Bug, status: Bug["status"]) => {
    const { error } = await sb.from("bug_reports").update({ status }).eq("id", b.id);
    if (error) toast(t("error") + " " + error.message); else load();
  };
  const name = (id: string) => people.find((p) => p.id === id)?.full_name ?? "?";
  const shown = list.filter((b) => show === "all" || b.status === "open");
  const copyAll = async () => {
    const txt = shown.map((b, i) => `${i + 1}. [${b.status}] ${when(b.created_at)} · ${name(b.user_id)} (${b.app_role ?? ""}) · page ${b.page ?? "-"}${b.photo_path ? " · has photo" : ""}\n${b.text}`).join("\n\n");
    try { await navigator.clipboard.writeText(`PurkuPro bug reports (${shown.length})\n\n${txt}`); toast("✓ " + t("bugCopied")); } catch { toast(t("error")); }
  };

  return (
    <>
      <Back onClick={() => nav(-1)} />
      <h1>{t("bugTitle")}</h1>
      <p className="sub">{t("bugSub")}</p>
      <div className="card">
        <label className="f" htmlFor="bug-t" style={{ marginTop: 0 }}>{t("bugWhat")}</label>
        <textarea id="bug-t" rows={5} value={text} placeholder={t("bugPh")} onChange={(e) => setText(e.target.value)} />
        {from && <p className="note">{t("bugPage")}: {from}</p>}
        {img && <div className="thumb"><img src={img.url} alt="" /><button onClick={() => setImg(null)} aria-label="x">×</button></div>}
        <label className="btn ghost" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Icon name="cam" /> {t("bugPhoto")}
          <input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const blob = await shrink(f, 1400); setImg({ blob, url: URL.createObjectURL(blob) }); } }} />
        </label>
        <button className="btn dark" disabled={busy || !text.trim() || !online} onClick={send}>{busy ? t("sending") : t("bugSend")}</button>
        {!online && <p className="note">{t("offline")}</p>}
      </div>

      <h2>{seesAll ? t("bugAll") : t("bugMine")}</h2>
      {seesAll && (
        <div className="chips" style={{ marginBottom: 10 }}>
          <button className={"chip" + (show === "open" ? " on" : "")} onClick={() => setShow("open")}>{t("bugOpen")} ({list.filter((b) => b.status === "open").length})</button>
          <button className={"chip" + (show === "all" ? " on" : "")} onClick={() => setShow("all")}>{t("bugEvery")} ({list.length})</button>
          {me!.is_dev && shown.length > 0 && <button className="chip" onClick={copyAll}>⧉ {t("bugCopy")}</button>}
        </div>
      )}
      <div className="list">
        {shown.length === 0 && <p className="sub">{t("bugNone")}</p>}
        {shown.map((b) => (
          <div key={b.id} className="card">
            <small style={{ color: "var(--mut)" }}>{when(b.created_at)} · {name(b.user_id)}{b.page ? " · " + b.page : ""} · <b style={{ color: b.status === "open" ? "var(--red)" : "var(--ok)" }}>{t("bugSt_" + b.status)}</b></small>
            <p style={{ margin: "6px 0", whiteSpace: "pre-wrap" }}>{b.text}</p>
            {b.photo_path && <Photo path={b.photo_path} style={{ maxWidth: "100%", borderRadius: 8 }} />}
            {me!.is_dev && (
              <div className="chips" style={{ marginTop: 8 }}>
                {(["open", "fixed", "wontfix"] as const).map((s) => <button key={s} className={"chip" + (b.status === s ? " on" : "")} onClick={() => setStatus(b, s)}>{t("bugSt_" + s)}</button>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
