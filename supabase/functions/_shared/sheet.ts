import { esc } from "./util.ts";

export const TASK_FI: Record<string, string> = {
  purku: "Purku", lajittelu: "Lajittelu", kuormaus: "Kuormaus", huolto: "Koneen huolto", siirto: "Koneen siirto", halli: "Hallityöt",
};
export const fiDate = (d: string) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`;
export const appUrl = () => (Deno.env.get("APP_URL") || "").replace(/\/$/, "");

type Row = { date: string; task: string; hours: number };
export type SheetView = {
  company: { name: string; business_id: string | null; address: string | null };
  site: string; client: string; worker: string; period_start: string; period_end: string;
  rows: Row[]; machines: string[] | null; total_hours: number;
  status: string; signed_name?: string | null; signed_at?: string | null; signature_png?: string | null; signature_hash?: string | null;
};

/** The TUNTILAPPU as email-safe HTML (client-facing, always Finnish). */
export function sheetHtml(s: SheetView, intro: string, link?: string) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;color:#111">
<div style="background:#0f0f0e;color:#fff;padding:12px 16px;font-weight:800;letter-spacing:2px">PURKUPRO</div>
<div style="height:6px;background:repeating-linear-gradient(-45deg,#F2E234 0 6px,#111 6px 12px);background-color:#F2E234"></div>
<p>${intro}</p>
<h2 style="margin:16px 0 4px">TUNTILAPPU</h2>
<div style="font-size:12px;color:#444">${esc(s.company.name)} (${esc(s.company.business_id)}), ${esc(s.company.address)}</div>
<table style="margin-top:10px;font-size:14px"><tr><td><b>Työmaa</b></td><td>${esc(s.site)}</td></tr><tr><td><b>Työntekijä</b></td><td>${esc(s.worker)}</td></tr><tr><td><b>Jakso</b></td><td>${fiDate(s.period_start)}–${fiDate(s.period_end)}</td></tr></table>
<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:14px"><tr style="border-bottom:2px solid #111"><th align="left">PVM</th><th align="left">Työtehtävä</th><th align="right">Työtunnit</th></tr>
${s.rows.map((r) => `<tr style="border-bottom:1px solid #ccc"><td>${fiDate(r.date)}</td><td>${esc(r.task)}</td><td align="right">${String(r.hours).replace(".", ",")}</td></tr>`).join("")}
<tr><td></td><td align="right"><b>Yhteensä</b></td><td align="right"><b>${String(s.total_hours).replace(".", ",")}</b></td></tr></table>
${s.machines?.length ? `<p style="background:#fbf6b8;border-left:4px solid #111;padding:6px 8px;font-size:13px"><b>Kone:</b> ${s.machines.map(esc).join(", ")} (vuokrattu kuljettajan kanssa)</p>` : ""}
<p><b>Tilaaja:</b> ${esc(s.client)}</p>
${s.status === "signed" ? `<p><b>Kuitattu:</b> ${esc(s.signed_name)}, ${esc(s.signed_at?.slice(0, 16).replace("T", " "))} UTC<br><span style="font-size:11px;color:#666">Tunniste ${esc(s.signature_hash)}</span></p>` : ""}
${link ? `<p><a href="${link}" style="display:inline-block;background:#F2E234;color:#111;padding:12px 18px;border-radius:8px;font-weight:700;text-decoration:none">Tarkista ja kuittaa tunnit</a></p><p style="font-size:12px;color:#666">Tiliä ei tarvita. Linkki: ${link}</p>` : ""}
</div>`;
}
