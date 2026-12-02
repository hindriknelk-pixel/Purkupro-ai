import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Back } from "../components";
import { useApp } from "../store";
import { PushError, disablePush, enablePush, makePushKeys, pushState, type PushState } from "../lib/push";

/** "Turn on chat notifications" card. compact = only shown while it is off. */
export function PushCard({ compact }: { compact?: boolean }) {
  const { t, toast } = useApp();
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { pushState().then(setSt).catch(() => setSt("off")); }, []);
  if (!st || st === "unsupported" || (compact && st === "on")) return null;
  const on = async () => {
    setBusy(true); setMsg("");
    try { await enablePush(); setSt("on"); toast("✓ " + t("pushOnOk")); }
    catch (e) {
      const s = e instanceof PushError ? e.step : "";
      const m = s === "denied" ? t("pushDenied") : s === "notSetUp" ? t("pushNotSetUp")
        : t("pushFail") + " (" + (s || "?") + ": " + (e as Error).message + ")";
      setMsg(m); toast(m);
      setSt(await pushState().catch(() => "off" as PushState));
    }
    setBusy(false);
  };
  const off = async () => { setBusy(true); await disablePush().catch(() => {}); setSt("off"); setBusy(false); };
  return (
    <div className="card" style={{ marginBottom: 12, borderColor: st === "on" ? "var(--line)" : "var(--y)", borderWidth: 2 }}>
      <b>🔔 {t("pushTitle")}</b>
      <p className="note" style={{ marginTop: 4 }}>{st === "needsHome" ? t("pushHome") : st === "denied" ? t("pushBlocked") : st === "on" ? t("pushIsOn") : t("pushSub")}</p>
      {st === "off" && <button className="btn sm" disabled={busy} onClick={on}>{busy ? t("pushWorking") : t("pushOn")}</button>}
      {msg && <p className="note" style={{ marginTop: 8, color: "var(--red, #e5484d)" }}>{msg}</p>}
      {st === "on" && <button className="btn sm ghost" disabled={busy} onClick={off}>{t("pushOff")}</button>}
    </div>
  );
}

/** Developer: one-time notification setup. Keys are made on this phone and never leave it except where you paste them. */
export function PushSetup() {
  const { t, toast } = useApp();
  const nav = useNavigate();
  const [k, setK] = useState<{ publicKey: string; privateKey: string; secret: string } | null>(null);
  const url = location.origin + "/api/push";
  const sql = k ? `insert into private.push_config (url, secret) values ('${url}', '${k.secret}')\non conflict (id) do update set url = excluded.url, secret = excluded.secret;` : "";
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); toast("✓ " + t("copied")); } catch { toast(t("error")); } };
  const row = (name: string, val: string) => (
    <div className="card" style={{ padding: 10 }}>
      <small style={{ color: "var(--mut)" }}>{name}</small>
      <div style={{ fontFamily: "monospace", fontSize: 12, wordBreak: "break-all", margin: "4px 0" }}>{val}</div>
      <button className="btn sm ghost" style={{ marginTop: 0 }} onClick={() => copy(val)}>⧉ {t("copy")}</button>
    </div>
  );
  return (
    <>
      <Back onClick={() => nav(-1)} />
      <h1>{t("pushSetupH")}</h1>
      <p className="sub">{t("pushSetupSub")}</p>
      {!k && <button className="btn dark" onClick={async () => setK(await makePushKeys())}>{t("pushMakeKeys")}</button>}
      {k && (
        <div className="list">
          <h2 style={{ margin: "6px 0 0" }}>1. Vercel</h2>
          <p className="note" style={{ marginTop: 0 }}>{t("pushStepVercel")}</p>
          {row("VAPID_PUBLIC_KEY", k.publicKey)}
          {row("VAPID_PRIVATE_KEY", k.privateKey)}
          {row("PUSH_SECRET", k.secret)}
          <h2 style={{ margin: "6px 0 0" }}>2. Supabase</h2>
          <p className="note" style={{ marginTop: 0 }}>{t("pushStepSql")}</p>
          {row("SQL", sql)}
          <h2 style={{ margin: "6px 0 0" }}>3.</h2>
          <p className="note" style={{ marginTop: 0 }}>{t("pushStepDone")}</p>
        </div>
      )}
    </>
  );
}
