// New problem report from the app (called by the database, with the shared secret).
// 1. Opens a GitHub issue labelled "app-report" so Claude can pick it up and fix it.
// 2. Sends a notification to developers' phones.
// Settings (Vercel > Project > Settings > Environment Variables):
//   PUSH_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (same as chat notifications)
//   GITHUB_TOKEN  fine-grained token with Issues: Read and write on the app's repository
//   GITHUB_REPO   optional, default hindriknelk-pixel/purkupro-ai
import webpush from "web-push";

const PUSH_HOSTS = /(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const clip = (s, n) => String(s ?? "").slice(0, n);

export default async function handler(req, res) {
  const secret = process.env.PUSH_SECRET;
  if (req.method !== "POST") return res.status(405).end();
  if (!secret || req.headers["x-push-secret"] !== secret) return res.status(401).end();
  const m = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
  const out = { issue: null, sent: 0 };

  const token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPO || "hindriknelk-pixel/purkupro-ai";
  if (token) {
    const first = clip(m.text, 400).split("\n")[0];
    const body = [
      clip(m.text, 4000).replace(/^/gm, "> "),
      "",
      `| | |`, `|---|---|`,
      `| From | ${clip(m.who, 80)} (${clip(m.role, 20) || "?"}) |`,
      `| Page | \`${clip(m.page, 200) || "-"}\` |`,
      `| Photo | ${m.photo ? "yes, open it in the app under Report a problem" : "no"} |`,
      `| Device | ${clip(m.device, 300).replace(/\|/g, "/")} |`,
      `| Report id | \`${clip(m.id, 40)}\` |`,
      "",
      "_Sent from the app's Report a problem form._",
    ].join("\n");
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "purkupro-app" },
        body: JSON.stringify({ title: `App report: ${first.length > 70 ? first.slice(0, 68) + "…" : first}`, body, labels: ["app-report"] }),
      });
      out.issue = r.ok ? (await r.json()).html_url : `error ${r.status}`;
    } catch (e) { out.issue = "error " + e.message; }
  }

  const pub = process.env.VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  const subs = (Array.isArray(m.subs) ? m.subs : []).slice(0, 50).filter((s) => {
    try { return new URL(s.endpoint).protocol === "https:" && PUSH_HOSTS.test(new URL(s.endpoint).hostname); } catch { return false; }
  });
  if (pub && priv && subs.length) {
    webpush.setVapidDetails("https://purkupro-ai.vercel.app", pub, priv);
    const payload = JSON.stringify({ title: "🐞 " + clip(m.who, 60), body: clip(m.text, 200), url: "/bugs", tag: "bug-" + clip(m.id, 40) });
    const r = await Promise.allSettled(subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high" })));
    out.sent = r.filter((x) => x.status === "fulfilled").length;
  }
  return res.status(200).json(out);
}
