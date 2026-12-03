import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Logo } from "../components";
import { useApp } from "../store";
import { LANGS, type Lang } from "../lib/strings";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Welcome link for a new person: add the app to the home screen first, then sign in there. */
export function Welcome() {
  const { t, setLang } = useApp();
  const [qs] = useSearchParams();
  const name = qs.get("name") || "";
  const email = qs.get("email") || "";
  const [ev, setEv] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
  const iosOther = ios && /CriOS|FxiOS|EdgiOS/.test(ua);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

  useEffect(() => {
    const l = qs.get("lang");
    if (l && (LANGS as readonly string[]).includes(l)) setLang(l as Lang);
    const on = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    const done = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", on); window.removeEventListener("appinstalled", done); };
  }, []); // eslint-disable-line

  const step = (n: number, title: string, body: React.ReactNode) => (
    <div className="card" style={{ position: "relative", zIndex: 2 }}>
      <b style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="mico" style={{ width: 30, height: 30, borderRadius: "50%", fontWeight: 800, background: "var(--y)", color: "#111" }}>{n}</span>{title}</b>
      <div style={{ marginTop: 8 }}>{body}</div>
    </div>
  );

  return (
    <div className="hero" style={{ minHeight: "100svh", margin: 0, justifyContent: "flex-start", gap: 16 }}>
      <Logo big />
      <div className="hi" style={{ position: "relative", zIndex: 2 }}><b>{t("welHi")}{name ? ", " + name.split(" ")[0] : ""}!</b><small>{t("welSub")}</small></div>
      {standalone ? (
        step(1, t("welReady"), <Link className="btn dark" to="/">{t("signIn")}</Link>)
      ) : (
        <>
          {step(1, t("welStep1"), ios ? (
            <>
              {iosOther && <p className="note" style={{ color: "var(--red)" }}>{t("welSafari")}</p>}
              <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
                <li>{t("welIos1")} <b>⬆︎</b></li>
                <li>{t("welIos2")}</li>
                <li>{t("welIos3")}</li>
              </ol>
            </>
          ) : ev && !installed ? (
            <button className="btn dark" onClick={async () => { await ev.prompt(); const c = await ev.userChoice; if (c.outcome === "accepted") setInstalled(true); }}>{t("welInstall")}</button>
          ) : installed ? (
            <p>✓ {t("welInstalled")}</p>
          ) : (
            <p style={{ margin: 0 }}>{t("welAndroid")}</p>
          ))}
          {step(2, t("welStep2"), (
            <>
              <p style={{ margin: 0 }}>{t("welSignIn")}</p>
              {email && <p style={{ margin: "8px 0 0" }}>{t(email.includes("@") ? "email" : "emailOrPhone")}: <b>{email}</b></p>}
              <p className="note">{t("welPw")}</p>
            </>
          ))}
          <Link to="/" style={{ position: "relative", zIndex: 2, color: "#fff", textAlign: "center", fontWeight: 600 }}>{t("welBrowser")}</Link>
        </>
      )}
    </div>
  );
}
