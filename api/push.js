// Sends phone notifications for new chat messages.
// GET  /api/push            -> { publicKey } so the app can subscribe.
// POST /api/push (from the database trigger, with the shared secret)
//      { title, body, url, tag, subs: [{ endpoint, p256dh, auth }] }
// Settings (Vercel > Project > Settings > Environment Variables):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SECRET
import webpush from "web-push";

const PUSH_HOSTS = /(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

export default async function handler(req, res) {
  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY, secret = process.env.PUSH_SECRET;
  if (req.method === "GET") return res.status(200).json({ publicKey: pub || null });
  if (req.method !== "POST") return res.status(405).end();
  if (!pub || !priv || !secret) return res.status(503).json({ error: "push not set up" });
  if (req.headers["x-push-secret"] !== secret) return res.status(401).end();

  const m = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  webpush.setVapidDetails("https://purkupro-ai.vercel.app", pub, priv);
  const payload = JSON.stringify({ title: String(m.title || "PurkuPro").slice(0, 80), body: String(m.body || "").slice(0, 200), url: String(m.url || "/"), tag: m.tag ? String(m.tag) : undefined });
  const subs = (Array.isArray(m.subs) ? m.subs : []).slice(0, 500).filter((s) => {
    try { return new URL(s.endpoint).protocol === "https:" && PUSH_HOSTS.test(new URL(s.endpoint).hostname); } catch { return false; }
  });
  const results = await Promise.allSettled(subs.map((s) =>
    webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: "high" })));
  const gone = subs.filter((_, i) => results[i].status === "rejected" && [404, 410].includes(results[i].reason?.statusCode)).map((s) => s.endpoint);
  return res.status(200).json({ sent: results.filter((r) => r.status === "fulfilled").length, failed: results.filter((r) => r.status === "rejected").length, gone });
}
