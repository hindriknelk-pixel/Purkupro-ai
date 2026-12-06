// Office adds a person from the app: makes the login (with a starting password)
// and the profile in one step. Only an active office (boss) user or a developer may call it.
// Settings (Vercel > Project > Settings > Environment Variables):
//   SUPABASE_SERVICE_ROLE_KEY  the Supabase secret key (server only, never in the app)
//   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY  already set for the app
import { randomInt } from "node:crypto";

const ROLES = ["laborer", "worker", "mechanic", "boss"];
const LANGS = ["fi", "et", "vro", "en", "ru"];
// No look-alike letters (0/O, 1/l/I), so it's easy to type from a message.
const ABC = "abcdefghjkmnpqrstuvwxyz23456789";
// Same rules as src/lib/login.ts: a phone number becomes a hidden placeholder email.
const PHONE_DOMAIN = "tel.purkupro.fi";
function loginEmail(input) {
  const raw = String(input || "").trim();
  const v = raw.toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return v;
  const ph = raw.normalize("NFKC").replace(/[^\p{L}\p{N}+@]/gu, "");
  if (!ph || /[\p{L}@]/u.test(ph)) return null;
  let d = ph.replace(/\D/g, "");
  if (ph.startsWith("+")) { /* international */ } else if (d.startsWith("00")) d = d.slice(2); else if (d.startsWith("0")) d = "358" + d.slice(1);
  return d.length >= 8 && d.length <= 15 ? `${d}@${PHONE_DOMAIN}` : null;
}
const makePassword = () => "Pp-" + Array.from({ length: 10 }, () => ABC[randomInt(ABC.length)]).join("");

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const anon = (process.env.VITE_SUPABASE_ANON_KEY || "").trim(), svc = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !anon || !svc) return res.status(503).json({ error: "notSetUp" });
  const token = (req.headers.authorization || "").replace(/^Bearer /i, "");
  if (!token) return res.status(401).json({ error: "signIn" });
  // New Supabase secret keys (sb_secret_...) go only in the apikey header; old
  // service_role keys are JWTs and also go in Authorization.
  const admin = { apikey: svc, "Content-Type": "application/json", ...(svc.startsWith("eyJ") ? { Authorization: `Bearer ${svc}` } : {}) };

  // Who is asking, and are they office?
  const me = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
  if (!me.ok) return res.status(401).json({ error: "signIn" });
  const { id: callerId } = await me.json();
  const pr = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(callerId)}&select=company_id,role,active,is_dev`, { headers: admin });
  if (!pr.ok) {
    const t = await pr.text();
    // 42501 = the key works but the server role has no table rights yet.
    return res.status(500).json({ error: /42501|permission denied/i.test(t) ? "serverGrants" : "serverKey", detail: `${pr.status} ${t.slice(0, 160)}` });
  }
  const caller = (await pr.json())[0];
  // Office, or a developer whatever role they are trying out.
  if (!caller || !caller.active || (caller.role !== "boss" && !caller.is_dev)) return res.status(403).json({ error: "officeOnly" });

  const m = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  const full_name = String(m.full_name || "").trim().slice(0, 80);
  const email = loginEmail(m.login ?? m.email);
  const role = ROLES.includes(m.role) ? m.role : null, lang = LANGS.includes(m.lang) ? m.lang : null;
  if (!full_name || !email || !role || !lang) return res.status(400).json({ error: "bad" });

  const password = makePassword();
  const cu = await fetch(`${url}/auth/v1/admin/users`, { method: "POST", headers: admin, body: JSON.stringify({ email, password, email_confirm: true }) });
  if (!cu.ok) {
    const t = await cu.text();
    return res.status(409).json({ error: /already|exists|registered/i.test(t) ? "exists" : "login", detail: t.slice(0, 200) });
  }
  const user = await cu.json();
  const uid = user.id || user.user?.id;
  const ins = await fetch(`${url}/rest/v1/profiles`, {
    method: "POST", headers: { ...admin, Prefer: "return=minimal" },
    body: JSON.stringify({ id: uid, company_id: caller.company_id, full_name, role, lang }),
  });
  if (!ins.ok) {
    await fetch(`${url}/auth/v1/admin/users/${uid}`, { method: "DELETE", headers: admin }); // undo the login
    return res.status(500).json({ error: "profile", detail: (await ins.text()).slice(0, 200) });
  }
  // Contact info for the People page (columns from 0016_contacts.sql; skipped quietly if not there yet).
  const isPhone = email.endsWith("@tel.purkupro.fi");
  await fetch(`${url}/rest/v1/profiles?id=eq.${uid}`, {
    method: "PATCH", headers: { ...admin, Prefer: "return=minimal" },
    body: JSON.stringify(isPhone ? { phone: "+" + email.split("@")[0] } : { email }),
  }).catch(() => {});
  await fetch(`${url}/rest/v1/profiles?id=eq.${uid}`, { // 0017_shown_role.sql
    method: "PATCH", headers: { ...admin, Prefer: "return=minimal" }, body: JSON.stringify({ shown_role: role }),
  }).catch(() => {});
  return res.status(200).json({ id: uid, email, password });
}
