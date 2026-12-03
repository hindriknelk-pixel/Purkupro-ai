import { useState } from "react";
import { sb } from "../lib/supabase";
import { useApp } from "../store";

/** Change your own password (in the profile sheet). */
export function PasswordCard() {
  const { t, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>🔑 {t("pwChange")}</button>;
  const save = async () => {
    if (a.length < 8) return setMsg(t("pwShort"));
    if (a !== b) return setMsg(t("pwMismatch"));
    setBusy(true); setMsg("");
    const { error } = await sb.auth.updateUser({ password: a });
    setBusy(false);
    if (error) return setMsg(t("error") + " " + error.message);
    toast("✓ " + t("pwOk")); setA(""); setB(""); setOpen(false);
  };
  return (
    <div className="card" style={{ margin: "12px 0" }}>
      <b>🔑 {t("pwChange")}</b>
      <label className="f" htmlFor="pw-a">{t("pwNew")}</label>
      <input id="pw-a" type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} />
      <label className="f" htmlFor="pw-b">{t("pwAgain")}</label>
      <input id="pw-b" type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} />
      {msg && <p className="note" style={{ color: "var(--red, #e5484d)" }}>{msg}</p>}
      <button className="btn dark" disabled={busy || !a || !b} onClick={save}>{t("pwSave")}</button>
      <button className="btn ghost" onClick={() => { setOpen(false); setMsg(""); }}>{t("cancel")}</button>
    </div>
  );
}
