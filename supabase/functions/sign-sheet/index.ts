// Public page backend for the client: no login, the secret link token is the key.
// GET ?token=... shows the sheet; POST {token, name, signature_png} signs it.
import { admin, handle, json, sendMail } from "../_shared/util.ts";
import { sheetHtml, type SheetView } from "../_shared/sheet.ts";

async function load(token: string) {
  const db = admin();
  const { data: s } = await db.from("client_sheets").select("*").eq("sign_token", token).maybeSingle();
  if (!s) return null;
  const [{ data: c }, { data: site }, { data: w }] = await Promise.all([
    db.from("companies").select("name, business_id, address").eq("id", s.company_id).single(),
    db.from("sites").select("name, client_name, client_email").eq("id", s.site_id).single(),
    db.from("profiles").select("full_name").eq("id", s.user_id).single(),
  ]);
  const view: SheetView = { company: c!, site: site!.name, client: site!.client_name, worker: w!.full_name, period_start: s.period_start, period_end: s.period_end, rows: s.rows, machines: s.machines, total_hours: Number(s.total_hours), status: s.status, signed_name: s.signed_name, signed_at: s.signed_at, signature_png: s.signature_png, signature_hash: s.signature_hash };
  return { db, s, view, clientEmail: site!.client_email as string | null };
}

const sha256 = async (t: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(handle(async (req) => {
  if (req.method === "GET") {
    const token = new URL(req.url).searchParams.get("token") || "";
    const x = await load(token);
    return x ? json(x.view) : json({ error: "not_found" }, 404);
  }
  const { token, name, signature_png } = await req.json();
  if (!name?.trim() || !String(signature_png || "").startsWith("data:image/png;base64,") || signature_png.length > 400_000) return json({ error: "bad_request" }, 400);
  const x = await load(token);
  if (!x) return json({ error: "not_found" }, 404);
  if (x.s.status === "signed") return json(x.view);
  const at = new Date().toISOString();
  const hash = await sha256(JSON.stringify({ id: x.s.id, rows: x.s.rows, total: x.s.total_hours, name: name.trim(), at }));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const { error } = await x.db.from("client_sheets").update({ status: "signed", signed_name: name.trim().slice(0, 120), signed_at: at, signature_png, signature_hash: hash, signed_ip: ip }).eq("id", x.s.id).eq("status", "sent");
  if (error) throw error;
  const view = { ...x.view, status: "signed", signed_name: name.trim(), signed_at: at, signature_hash: hash };
  const to = [x.clientEmail, Deno.env.get("OFFICE_EMAIL")].filter(Boolean) as string[];
  if (to.length) await sendMail(to, `Kuitattu: tuntilappu ${view.worker}`, sheetHtml(view, "Tuntilappu on kuitattu. Tämä on kopionne."));
  return json(view);
}));
