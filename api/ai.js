// Repair assistant for one machine or work car. Reads its repair history and the
// team's notes, so what one operator learns helps the next one. Runs on Vercel
// (moved here from the Supabase edge function so no separate deploy is needed).
// Settings (Vercel > Project > Settings > Environment Variables):
//   ANTHROPIC_API_KEY          from console.anthropic.com (server only, never in the app)
//   SUPABASE_SERVICE_ROLE_KEY  already set for Add person
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY  already set for the app
import Anthropic from "@anthropic-ai/sdk";

export const config = { maxDuration: 120 };

const MODEL = "claude-opus-5-5";
const LANG = { fi: "Finnish", et: "Estonian", en: "English", ru: "Russian" };
const SEV = { ok: "still works", lim: "limited use", stop: "stopped" };

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const anon = (process.env.VITE_SUPABASE_ANON_KEY || "").trim(), svc = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: "aiNotSetUp" });
  if (!url || !anon || !svc) return res.status(503).json({ error: "notSetUp" });
  const token = (req.headers.authorization || "").replace(/^Bearer /i, "");
  if (!token) return res.status(401).json({ error: "signIn" });
  const admin = { apikey: svc, "Content-Type": "application/json", ...(svc.startsWith("eyJ") ? { Authorization: `Bearer ${svc}` } : {}) };
  const get = async (path) => { const r = await fetch(`${url}/rest/v1/${path}`, { headers: admin }); return r.ok ? r.json() : []; };
  const add = (table, row) => fetch(`${url}/rest/v1/${table}`, { method: "POST", headers: { ...admin, Prefer: "return=representation" }, body: JSON.stringify(row) }).then((r) => (r.ok ? r.json() : [])).then((a) => a[0]);

  // Who is asking. Regular workers have no machine access.
  const u = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
  if (!u.ok) return res.status(401).json({ error: "signIn" });
  const { id: uid } = await u.json();
  const me = (await get(`profiles?id=eq.${encodeURIComponent(uid)}&select=id,company_id,full_name,role,lang,active`))[0];
  if (!me || !me.active || me.role === "laborer") return res.status(403).json({ error: "forbidden" });

  const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  const question = String(b.question || "").trim().slice(0, 4000);
  if (!b.machine_id || !question) return res.status(400).json({ error: "bad" });
  const mid = encodeURIComponent(b.machine_id), co = encodeURIComponent(me.company_id);
  const m = (await get(`machines?id=eq.${mid}&company_id=eq.${co}&select=*`))[0];
  if (!m) return res.status(404).json({ error: "notFound" });
  const [issues, notes, history, people] = await Promise.all([
    get(`issues?machine_id=eq.${mid}&order=created_at.asc&limit=60&select=*`),
    get(`machine_notes?machine_id=eq.${mid}&order=created_at.asc&limit=80&select=*`),
    get(`ai_messages?machine_id=eq.${mid}&order=created_at.desc&limit=10&select=role,content`),
    get(`profiles?company_id=eq.${co}&select=id,full_name,role`),
  ]);
  const name = (id) => people.find((p) => p.id === id)?.full_name ?? "?";
  const mechanic = people.find((p) => p.role === "mechanic")?.full_name ?? "the mechanic";
  const day = (t) => (t || "").slice(0, 10);
  const car = m.kind === "car", unit = car ? "km" : "h";

  const system = `You are the repair assistant inside PurkuPro AI, the app of a demolition company in Finland. You help machine operators, drivers and the mechanic find and fix problems on one specific ${car ? "work car or van" : "machine"}. The person asking is ${me.full_name} (${me.role}).
Use its own history and notes below. If something similar happened before, say so and what fixed it. Give practical numbered checks from simplest to hardest. Safety first: ${car ? "park safely, engine off, handbrake on, let hot parts cool" : "attachment on the ground, engine off, hydraulic pressure released, lock-out before touching hydraulics"}. Say clearly when to stop using it and call ${mechanic} or the dealer. If unsure, say what to check rather than guessing. Keep it short enough to read on a phone at a site. Plain text, no markdown headings or bold. Reply in ${LANG[b.lang] ?? LANG[me.lang] ?? "Finnish"} unless the person writes in another language, then use theirs.

${car ? "CAR" : "MACHINE"}: ${m.name} ${m.type ?? ""}, ${car ? `plate ${m.serial ?? "?"}${m.vin ? `, VIN ${m.vin}` : ""}` : `year ${m.year ?? "?"}, serial ${m.serial ?? "?"}`}, ${car ? "odometer" : "hour meter"} ${m.hours} ${unit}, last service at ${m.last_service_hours} ${unit}, service interval ${m.service_every} ${unit}${car && m.inspection_due ? `, next inspection ${m.inspection_due}` : ""}.
REPAIR HISTORY:
${issues.map((i) => `- ${day(i.created_at)} reported by ${name(i.reported_by)} (${SEV[i.severity] ?? i.severity}, ${i.status}): ${i.text}${i.fix_note ? ` | FIX by ${name(i.fixed_by)} ${day(i.fixed_at)}: ${i.fix_note}` : ""}`).join("\n") || "none"}
TEAM NOTES:
${notes.map((n) => `- ${day(n.created_at)} ${name(n.author_id)}: ${n.text}`).join("\n") || "none"}`;

  const content = [];
  if (b.image_base64) content.push({ type: "image", source: { type: "base64", media_type: b.image_type || "image/jpeg", data: b.image_base64 } });
  content.push({ type: "text", text: question });
  const messages = history.reverse().map((h) => ({ role: h.role, content: h.content }));
  while (messages.length && messages[0].role !== "user") messages.shift(); // must start with the user
  messages.push({ role: "user", content });

  await add("ai_messages", { company_id: me.company_id, machine_id: m.id, author_id: me.id, role: "user", content: question });
  let answer = null;
  try {
    const client = new Anthropic();
    const r = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system,
      messages,
      output_config: { effort: "medium" },
      // On a policy decline the API retries on a suitable model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    if (r.stop_reason !== "refusal") answer = r.content.filter((x) => x.type === "text").map((x) => x.text).join("\n").trim();
  } catch (e) {
    const status = e?.status ?? 0;
    return res.status(502).json({ error: /credit balance/i.test(String(e?.message)) ? "aiCredit" : status === 401 ? "aiKey" : status === 429 || status === 529 ? "aiBusy" : "aiFailed", detail: String(e?.message || e).slice(0, 200) });
  }
  if (!answer) return res.status(422).json({ error: "refused" });
  const saved = await add("ai_messages", { company_id: me.company_id, machine_id: m.id, author_id: null, role: "assistant", content: answer });
  return res.status(200).json({ answer, message: saved });
}
