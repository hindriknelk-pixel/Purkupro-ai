import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ICON } from "./lib/icons";
import { photoUrl } from "./lib/supabase";
import { taskName } from "./lib/i18n";
import { fmt, isWeekday, lastDay, mname, pad, perLbl, today, ymAdd, ymOf } from "./lib/util";
import { useApp } from "./store";
import { Xmas } from "./Xmas";
import type { Company, Entry, Issue, Sheet } from "./lib/types";

/**
 * Fetches a PDF and saves it: the share sheet on phones (Save to Files / Downloads / WhatsApp),
 * a normal file download on computers. If that is blocked, shows an "open PDF" link to tap instead.
 */
export function PdfButton({ url, name, init, label, dark = true }: { url: string; name: string; init?: () => Promise<RequestInit>; label: string; dark?: boolean }) {
  const { t, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setOpen(null);
    let blobUrl = "";
    try {
      const r = await fetch(url, init ? await init() : undefined);
      if (!r.ok) throw new Error((await r.text()).slice(0, 200));
      const blob = new Blob([await r.arrayBuffer()], { type: "application/pdf" });
      const file = new File([blob], name, { type: "application/pdf" });
      blobUrl = URL.createObjectURL(blob);
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: name });
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
          setOpen(blobUrl); // share not allowed: let them tap a link instead
          return;
        }
      }
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setOpen(blobUrl);
    } catch (e) {
      toast(t("pdfFail") + (e instanceof Error && e.message ? ` (${e.message})` : ""));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button className={"btn " + (dark ? "dark" : "ghost")} disabled={busy} onClick={go}>{busy ? "…" : "⬇ " + label}</button>
      {open && <p className="note" style={{ textAlign: "center" }}><a href={open} download={name} target="_blank" rel="noopener">📄 {t("pdfOpen")}: {name}</a></p>}
    </>
  );
}

/** Our own fixed SVG icons (never user content). */
export const Icon = ({ name, style }: { name: string; style?: React.CSSProperties }) => (
  <span style={{ display: "inline-grid", ...style }} dangerouslySetInnerHTML={{ __html: ICON[name] ?? "" }} />
);

/** The app shell shares how to open the side menu and the total of red counts. */
export const MenuCtx = createContext<{ open: () => void; count: number } | null>(null);

export const Logo = ({ big, menu }: { big?: boolean; menu?: boolean }) => {
  const { t } = useApp();
  const m = useContext(MenuCtx);
  const withMenu = menu && !!m;
  const inner = (
    <>
      <span className="logo-badge">
        <img src="/badge.svg" alt="" />
      </span>
      {big && <Xmas />}
      <b>PURKUPRO{withMenu && <span className="mtab"><i className="br" /><i className="bl" />{t("menu")}{m!.count > 0 && <em>{m!.count}</em>}</span>}</b>
    </>
  );
  const cls = "logo" + (big ? " big" : "") + (withMenu ? " has-menu" : "");
  return withMenu ? <button type="button" className={cls} onClick={m!.open} aria-label={t("menu")}>{inner}</button> : <span className={cls}>{inner}</span>;
};

export const Pill = ({ cls, children }: { cls: string; children: ReactNode }) => <span className={"pill " + cls}>{children}</span>;

export const Back = ({ onClick }: { onClick: () => void }) => {
  const { t } = useApp();
  return (
    <button className="back" onClick={onClick}>
      {t("back")}
    </button>
  );
};

export function MonthNav({ ym, setYm }: { ym: string; setYm: (v: string) => void }) {
  const { lang } = useApp();
  return (
    <div className="mnav">
      <button onClick={() => setYm(ymAdd(ym, -1))} aria-label="‹">‹</button>
      <b>{mname(ym, lang)}</b>
      <button onClick={() => setYm(ymAdd(ym, 1))} aria-label="›" disabled={ym >= ymOf(today())}>›</button>
    </div>
  );
}

export function Photo({ path, style }: { path: string; style?: React.CSSProperties }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    photoUrl(path).then(setSrc);
  }, [path]);
  return src ? <img src={src} alt="" style={style} /> : null;
}

export const missingDays = (entries: Entry[], ym: string) => {
  const have = new Set(entries.map((e) => e.work_date)), r: string[] = [];
  for (let d = 1; d <= lastDay(ym); d++) {
    const k = `${ym}-${pad(d)}`;
    if (k < today() && isWeekday(k) && !have.has(k)) r.push(k);
  }
  return r;
};

/** Monthly sheet for the office (Tunnileht), in the app language. */
export function MonthPaper({ name, ym, entries }: { name: string; ym: string; entries: Entry[] }) {
  const { t, lang, site } = useApp();
  const miss = missingDays(entries, ym);
  const all = [...entries.map((e) => e.work_date), ...miss].sort();
  const total = entries.reduce((a, e) => a + Number(e.paid_hours), 0);
  return (
    <div className="paper">
      <div className="ph">
        <Logo />
        <div style={{ textAlign: "right" }}>
          <h3>{t("monthH").toUpperCase()}</h3>
          <small style={{ fontSize: 14 }}>
            <b>{name}</b> · {mname(ym, lang)}
          </small>
        </div>
      </div>
      <div className="scroll">
        <table className="mt">
          <thead>
            <tr><th>{t("date")}</th><th>{t("obj")}</th><th>{t("kind")}</th><th>{t("time")}</th><th className="num">{t("hours")}</th></tr>
          </thead>
          <tbody>
            {all.map((k) => {
              const e = entries.find((x) => x.work_date === k);
              const d = `${+k.slice(8)}.${+k.slice(5, 7)}`;
              return e ? (
                <tr key={k}>
                  <td>{d}{e.queued ? " ⟳" : ""}</td>
                  <td className="w">{(site(e.site_id)?.name ?? "").split(",")[0]}</td>
                  <td className="w">{taskName(e.task, lang) ?? e.task}</td>
                  <td className="w">{e.start_time.slice(0, 5)}–<wbr />{e.end_time.slice(0, 5)}</td>
                  <td className="num">{fmt(Number(e.paid_hours), lang)}</td>
                </tr>
              ) : (
                <tr key={k}>
                  <td style={{ color: "#c62a1d" }}>{d}</td>
                  <td colSpan={4} style={{ color: "#c62a1d" }}>{t("missing")}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr><td colSpan={4} className="num">{t("total")}</td><td className="num">{fmt(total, lang)}</td></tr>
          </tfoot>
        </table>
      </div>
      <div className="pstripe" />
    </div>
  );
}

export type SheetLike = Pick<Sheet, "period_start" | "period_end" | "rows" | "machines" | "total_hours" | "status" | "signed_name" | "signed_at" | "signature_png">;

/** Client sheet (TUNTILAPPU). Always Finnish: it goes to Finnish clients. */
/** Machine summary under the rows, with hours per machine and without one.
 *  Sheets sent before rows carried a machine keep the plain "Kone" line. Same logic in api/_sheet.js. */
function machineLines(s: SheetLike): [string, string][] {
  const list = s.machines ?? [];
  if (!list.length) return [];
  if (!s.rows.some((r) => r.machine !== undefined)) return [["Kone:", `${list.join(", ")} (vuokrattu kuljettajan kanssa)`]];
  const f = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
  const sum = (m: string | null) => s.rows.filter((r) => (r.machine ?? null) === m).reduce((a, r) => a + Number(r.hours), 0);
  const out: [string, string][] = list.map((m) => ["Kone:", `${m}, ${f(sum(m))} h (vuokrattu kuljettajan kanssa)`]);
  if (s.rows.some((r) => !r.machine)) out.push(["Ilman konetta:", `${f(sum(null))} h`]);
  return out;
}

export function ClientPaper({ company, site, client, worker, s }: { company: Pick<Company, "name" | "business_id" | "address">; site: string; client: string; worker: string; s: SheetLike }) {
  const f = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
  return (
    <div className="paper">
      <div className="ph">
        <Logo />
        <div style={{ textAlign: "right" }}>
          <h3>TUNTILAPPU</h3>
          <small>{company.name} ({company.business_id}), {company.address}</small>
        </div>
      </div>
      <div className="kv">
        <span>Työmaa</span><div>{site}</div>
        <span>Työntekijä</span><div>{worker}</div>
        <span>Jakso</span><div>{perLbl(s.period_start, s.period_end)}</div>
      </div>
      <div className="scroll">
        <table>
          <thead><tr><th>PVM</th><th>Työtehtävä</th><th className="num">Työtunnit</th></tr></thead>
          <tbody>
            {s.rows.map((r) => (
              <tr key={r.date}><td>{+r.date.slice(8)}.{+r.date.slice(5, 7)}.</td><td className="w">{r.task}{s.machines?.length && r.machine !== undefined ? <><br /><small>{r.machine ?? "ilman konetta"}</small></> : null}</td><td className="num">{f(r.hours)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><td></td><td className="num">Yhteensä</td><td className="num">{f(Number(s.total_hours))}</td></tr></tfoot>
        </table>
      </div>
      {s.machines?.length ? <div className="mach">{machineLines(s).map(([k, v]) => <div key={k + v}><b>{k}</b> {v}</div>)}</div> : null}
      <div className="signrow">
        <div><b>Tilaaja</b><br />{client}</div>
        <div>
          <b>Kuittaus</b>
          {s.status === "signed" && (
            <>
              {s.signature_png && <img src={s.signature_png} alt="" />}
              <small>{s.signed_name}, {s.signed_at ? new Date(s.signed_at).toLocaleString("fi") : ""}</small>
            </>
          )}
        </div>
      </div>
      <div className="pstripe" />
    </div>
  );
}

export function SignaturePad({ onChange }: { onChange: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { t } = useApp();
  useEffect(() => {
    const c = ref.current!, r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    c.width = r.width * dpr;
    c.height = r.height * dpr;
    const x = c.getContext("2d")!;
    x.scale(dpr, dpr);
    x.lineWidth = 2.6;
    x.lineCap = "round";
    x.lineJoin = "round";
    x.strokeStyle = "#0b2a6b";
    let down = false;
    const pt = (e: PointerEvent) => {
      const b = c.getBoundingClientRect();
      return [e.clientX - b.left, e.clientY - b.top] as const;
    };
    c.onpointerdown = (e) => {
      down = true;
      c.setPointerCapture(e.pointerId);
      const [a, b] = pt(e);
      x.beginPath();
      x.moveTo(a, b);
    };
    c.onpointermove = (e) => {
      if (!down) return;
      const [a, b] = pt(e);
      x.lineTo(a, b);
      x.stroke();
    };
    c.onpointerup = c.onpointercancel = () => {
      if (down) onChange(c.toDataURL("image/png"));
      down = false;
    };
  }, [onChange]);
  return (
    <>
      <canvas className="sig" ref={ref} />
      <button
        className="back"
        onClick={() => {
          const c = ref.current!;
          c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
          onChange(null);
        }}
      >
        {t("clear")}
      </button>
    </>
  );
}

export const machineStatus = (issues: Issue[], mid: string) => {
  const open = issues.filter((i) => i.machine_id === mid && i.status !== "fixed");
  if (open.some((i) => i.status === "progress")) return "repair";
  if (open.some((i) => i.severity === "stop")) return "stop";
  return open.length ? "issue" : "ok";
};
export const ST_LABEL: Record<string, string> = { ok: "st_ok", issue: "st_issue", repair: "st_repair", stop: "st_stop" };

/** Adjustable wrench: the "report a problem" button in the header and the hint on the home page. */
export function Wrench({ size = 18 }: { size?: number }) {
  // Classic adjustable wrench: open jaw, worm-screw window, long handle with a hanging hole.
  return (
    <svg width={size} height={size} viewBox="3 3 42 42" aria-hidden="true">
      <g transform="rotate(-38 24 24)" fill="currentColor">
        <path fillRule="evenodd" d="M16 20.6 14 16 5.5 15.8 4 20 10 21.6 10 25 4.2 26.2 6.2 30.6 14.6 30.4 16.4 27.4 41.5 26.8a3.4 3.4 0 0 0 0-6.8Z M41.3 22a1.4 1.4 0 1 0 .01 0Z M11.6 22.1h3.2v4h-3.2Z" />
        <path d="M11.6 23.4h3.2M11.6 24.8h3.2" stroke="currentColor" strokeWidth=".8" />
      </g>
    </svg>
  );
}
