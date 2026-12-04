// Public backend for the client's signing page: no login, the secret link token is the key.
// GET ?token=... shows the sheet; POST {token, name, signature_png} signs it.
import { createHash } from "node:crypto";
import { body, db, q, sendMail, sheetHtml } from "./_sheet.js";

async function load(d, token) {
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

export default async function handler(req, res) {
  const d = db();
  if (!d) return res.status(503).json({ error: "notSetUp" });
  try {
    if (req.method === "GET") {
      const x = await load(d, String(req.query?.token || ""));
      return x ? res.status(200).json(x.view) : res.status(404).json({ error: "notFound" });
    }
    if (req.method !== "POST") return res.status(405).end();
    const { token, name, signature_png } = body(req);
    if (!String(name || "").trim() || !String(signature_png || "").startsWith("data:image/png;base64,") || signature_png.length > 400_000) return res.status(400).json({ error: "bad" });
    const x = await load(d, token);
    if (!x) return res.status(404).json({ error: "notFound" });
    if (x.s.status === "signed") return res.status(200).json(x.view);
    const at = new Date().toISOString(), nm = String(name).trim().slice(0, 120);
    const hash = createHash("sha256").update(JSON.stringify({ id: x.s.id, rows: x.s.rows, total: x.s.total_hours, name: nm, at })).digest("hex");
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || null;
    await d.rest(`client_sheets?id=eq.${q(x.s.id)}&status=eq.sent`, { method: "PATCH", body: JSON.stringify({ status: "signed", signed_name: nm, signed_at: at, signature_png, signature_hash: hash, signed_ip: ip }) });
    const view = { ...x.view, status: "signed", signed_name: nm, signed_at: at, signature_hash: hash };
    const to = [x.clientEmail, process.env.OFFICE_EMAIL].filter(Boolean);
    if (to.length) await sendMail(to, `Kuitattu: tuntilappu ${view.worker}`, sheetHtml(view, "Tuntilappu on kuitattu. Tämä on kopionne."));
    return res.status(200).json(view);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "server" });
  }
}
