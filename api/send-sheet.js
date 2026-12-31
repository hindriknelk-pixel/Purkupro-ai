// Makes the client sheet (TUNTILAPPU) for one site and period from the worker's
// logged days, freezes the rows, and emails the client a signing link (or returns
// the link to share by hand when email is not set up).
import { appUrl, body, db, fiDate, q, sendMail, sheetHtml, TASK_FI } from "./_sheet.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  const d = db();
  if (!d) return res.status(503).json({ error: "notSetUp" });
  try {
    const u = await d.user((req.headers.authorization || "").replace(/^Bearer /i, ""));
    if (!u) return res.status(401).json({ error: "signIn" });
    const [me] = await d.rest(`profiles?id=eq.${q(u.id)}&select=id,company_id,full_name,active`);
    if (!me?.active) return res.status(403).json({ error: "noProfile" });

    const { site_id, period_start, period_end, to } = body(req);
    if (!/^\d{4}-\d\d-\d\d$/.test(period_start || "") || !/^\d{4}-\d\d-\d\d$/.test(period_end || "")) return res.status(400).json({ error: "bad" });
    const [site] = await d.rest(`sites?id=eq.${q(site_id)}&company_id=eq.${q(me.company_id)}&select=*`);
    if (!site?.client_name) return res.status(400).json({ error: "noClient" });
    const email = String(to || site.client_email || "").trim();

    const days = await d.rest(`day_entries?user_id=eq.${q(me.id)}&site_id=eq.${q(site.id)}&work_date=gte.${period_start}&work_date=lte.${period_end}&select=work_date,task,client_hours,machine_id&order=work_date`);
    if (!days.length) return res.status(400).json({ error: "noDays" });
    const mids = [...new Set(days.map((x) => x.machine_id).filter(Boolean))];
    const ms = mids.length ? await d.rest(`machines?id=in.(${mids.map(q).join(",")})&select=id,name,type`) : [];
    const label = new Map(ms.map((m) => [m.id, [m.name, m.type].filter(Boolean).join(" ")]));
    // machine: null means the day was worked without one
    const rows = days.map((x) => ({ date: x.work_date, task: TASK_FI[x.task] ?? x.task, hours: Number(x.client_hours), machine: label.get(x.machine_id) ?? null }));
    const total = rows.reduce((a, r) => a + r.hours, 0);

    const [old] = await d.rest(`client_sheets?user_id=eq.${q(me.id)}&site_id=eq.${q(site.id)}&period_start=eq.${period_start}&select=id,status`);
    if (old?.status === "signed") return res.status(409).json({ error: "alreadySigned" });
    const record = { company_id: me.company_id, user_id: me.id, site_id: site.id, period_start, period_end, status: "sent", rows, machines: [...new Set(label.values())], total_hours: total, sent_at: new Date().toISOString(), sent_to: email || null, sign_token: crypto.randomUUID() };
    const ret = { headers: { Prefer: "return=representation" } };
    const [sheet] = old
      ? await d.rest(`client_sheets?id=eq.${q(old.id)}`, { method: "PATCH", body: JSON.stringify(record), ...ret })
      : await d.rest("client_sheets", { method: "POST", body: JSON.stringify(record), ...ret });

    const [company] = await d.rest(`companies?id=eq.${q(me.company_id)}&select=name,business_id,address`);
    const link = `${appUrl(req)}/sign/${sheet.sign_token}`;
    const emailed = email ? await sendMail([email], `Tuntilappu ${fiDate(period_start)}–${fiDate(period_end)} · ${me.full_name}`,
      sheetHtml({ company, site: site.name, client: site.client_name, worker: me.full_name, period_start, period_end, rows, machines: record.machines, total_hours: total, status: "sent" },
        `Hei, ohessa ${company.name}:n tuntilappu. Tarkista tunnit ja kuittaa alla olevasta linkistä.`, link)) : false;
    return res.status(200).json({ sheet, link, emailed });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "server", detail: String(e.message || e).slice(0, 200) });
  }
}
