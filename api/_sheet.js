// Shared helpers for the client sheet (TUNTILAPPU) API routes. Not a route itself (leading underscore).
// Settings (Vercel > Project > Settings > Environment Variables):
//   SUPABASE_SERVICE_ROLE_KEY            already set for Add person
//   RESEND_API_KEY, MAIL_FROM            optional: email the sheet (Resend, verified sender domain)
//   OFFICE_EMAIL                         optional: copy of signed sheets
export function db() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const anon = (process.env.VITE_SUPABASE_ANON_KEY || "").trim(), svc = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !anon || !svc) return null;
  const h = { apikey: svc, "Content-Type": "application/json", ...(svc.startsWith("eyJ") ? { Authorization: `Bearer ${svc}` } : {}) };
  const rest = async (path, opt = {}) => {
    const r = await fetch(`${url}/rest/v1/${path}`, { ...opt, headers: { ...h, ...(opt.headers || {}) } });
    const text = await r.text();
    if (!r.ok) throw Object.assign(new Error(`${r.status} ${text.slice(0, 200)}`), { status: r.status });
    return text ? JSON.parse(text) : null;
  };
  const user = async (token) => {
    const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
    return r.ok ? r.json() : null;
  };
  return { rest, user };
}

export const q = encodeURIComponent;
export const TASK_FI = { purku: "Purku", lajittelu: "Lajittelu", kuormaus: "Kuormaus", huolto: "Koneen huolto", siirto: "Koneen siirto", halli: "Hallityöt" };
export const fiDate = (d) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`;
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Send an email with Resend. Returns false when email is not set up or fails. */
export async function sendMail(to, subject, html) {
  const key = (process.env.RESEND_API_KEY || "").trim(), from = (process.env.MAIL_FROM || "").trim();
  if (!key || !from || !to.length) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!r.ok) console.error("mail failed", r.status, (await r.text()).slice(0, 300));
  return r.ok;
}

/** Machine summary under the rows, with hours per machine and without one.
 *  Sheets sent before rows carried a machine keep the plain "Kone" line. Same logic in src/components.tsx. */
export function machineLines(s) {
  const list = s.machines ?? [];
  if (!list.length) return [];
  if (!s.rows.some((r) => r.machine !== undefined)) return [["Kone:", `${list.join(", ")} (vuokrattu kuljettajan kanssa)`]];
  const f = (n) => String(Math.round(n * 10) / 10).replace(".", ",");
  const sum = (m) => s.rows.filter((r) => (r.machine ?? null) === m).reduce((a, r) => a + Number(r.hours), 0);
  const out = list.map((m) => ["Kone:", `${m}, ${f(sum(m))} h (vuokrattu kuljettajan kanssa)`]);
  if (s.rows.some((r) => !r.machine)) out.push(["Ilman konetta:", `${f(sum(null))} h`]);
  return out;
}
/** What a row says about the machine: its name, "ilman konetta", or nothing when the sheet has no machine info per day. */
export const rowMachine = (s, r) => (s.machines?.length && r.machine !== undefined ? r.machine ?? "ilman konetta" : "");

/** The TUNTILAPPU as email-safe HTML (client-facing, always Finnish). */
export function sheetHtml(s, intro, link) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;color:#111">
<div style="background:#0f0f0e;color:#fff;padding:12px 16px;font-weight:800;letter-spacing:2px">PURKUPRO</div>
<div style="height:6px;background:#F2E234"></div>
<p>${intro}</p>
<h2 style="margin:16px 0 4px">TUNTILAPPU</h2>
<div style="font-size:12px;color:#444">${esc(s.company.name)} (${esc(s.company.business_id)}), ${esc(s.company.address)}</div>
<table style="margin-top:10px;font-size:14px"><tr><td><b>Työmaa</b></td><td>${esc(s.site)}</td></tr><tr><td><b>Työntekijä</b></td><td>${esc(s.worker)}</td></tr><tr><td><b>Jakso</b></td><td>${fiDate(s.period_start)}–${fiDate(s.period_end)}</td></tr></table>
<table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:14px"><tr style="border-bottom:2px solid #111"><th align="left">PVM</th><th align="left">Työtehtävä</th><th align="right">Työtunnit</th></tr>
${s.rows.map((r) => `<tr style="border-bottom:1px solid #ccc"><td>${fiDate(r.date)}</td><td>${esc(r.task)}${rowMachine(s, r) ? `<br><span style="font-size:12px;color:#666">${esc(rowMachine(s, r))}</span>` : ""}</td><td align="right">${String(r.hours).replace(".", ",")}</td></tr>`).join("")}
<tr><td></td><td align="right"><b>Yhteensä</b></td><td align="right"><b>${String(s.total_hours).replace(".", ",")}</b></td></tr></table>
${s.machines?.length ? `<p style="background:#fbf6b8;border-left:4px solid #111;padding:6px 8px;font-size:13px">${machineLines(s).map(([k, v]) => `<b>${k}</b> ${esc(v)}`).join("<br>")}</p>` : ""}
<p><b>Tilaaja:</b> ${esc(s.client)}</p>
${s.status === "signed" ? `<p><b>Kuitattu:</b> ${esc(s.signed_name)}, ${esc(s.signed_at?.slice(0, 16).replace("T", " "))} UTC<br><span style="font-size:11px;color:#666">Tunniste ${esc(s.signature_hash)}</span></p>` : ""}
${link ? `<p><a href="${link}" style="display:inline-block;background:#F2E234;color:#111;padding:12px 18px;border-radius:8px;font-weight:700;text-decoration:none">Tarkista ja kuittaa tunnit</a></p><p style="font-size:12px;color:#666">Tiliä ei tarvita. Linkki: ${link}</p>` : ""}
</div>`;
}

export const body = (req) => (typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {});
export const appUrl = (req) => (process.env.APP_URL || `https://${req.headers["x-forwarded-host"] || req.headers.host}`).replace(/\/$/, "");

/** Loads a client sheet by its secret signing token, with the names shown on the paper. */
export async function loadSheet(d, token) {
  if (!/^[0-9a-f-]{36}$/i.test(token || "")) return null;
  const [s] = await d.rest(`client_sheets?sign_token=eq.${q(token)}&select=*`);
  if (!s) return null;
  const [[c], [site], [w]] = await Promise.all([
    d.rest(`companies?id=eq.${q(s.company_id)}&select=name,business_id,address`),
    d.rest(`sites?id=eq.${q(s.site_id)}&select=name,client_name,client_email`),
    d.rest(`profiles?id=eq.${q(s.user_id)}&select=full_name`),
  ]);
  const view = { company: c, site: site.name, client: site.client_name, worker: w.full_name, period_start: s.period_start, period_end: s.period_end, rows: s.rows, machines: s.machines, total_hours: Number(s.total_hours), status: s.status, signed_name: s.signed_name, signed_at: s.signed_at, signature_png: s.signature_png, signature_hash: s.signature_hash };
  return { s, view, clientEmail: site.client_email };
}
