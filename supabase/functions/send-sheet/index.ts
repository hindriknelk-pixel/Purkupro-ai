// Makes the client sheet (TUNTILAPPU) for one site and period from the
// worker's logged days, freezes the rows, and emails the client a signing link.
import { admin, caller, handle, json, sendMail } from "../_shared/util.ts";
import { appUrl, fiDate, sheetHtml, TASK_FI } from "../_shared/sheet.ts";

Deno.serve(handle(async (req) => {
  const db = admin(), me = await caller(req, db);
  const { site_id, period_start, period_end, to } = await req.json();
  const { data: site } = await db.from("sites").select("*").eq("id", site_id).eq("company_id", me.company_id).single();
  if (!site || !site.client_name) return json({ error: "no_client_site" }, 400);
  const email = (to || site.client_email || "").trim();

  const { data: days } = await db.from("day_entries").select("work_date, task, client_hours, machine_id")
    .eq("user_id", me.id).eq("site_id", site.id).gte("work_date", period_start).lte("work_date", period_end).order("work_date");
  if (!days?.length) return json({ error: "no_days" }, 400);
  const rows = days.map((d) => ({ date: d.work_date, task: TASK_FI[d.task] ?? d.task, hours: Number(d.client_hours) }));
  const total = rows.reduce((a, r) => a + r.hours, 0);
  const mids = [...new Set(days.map((d) => d.machine_id).filter(Boolean))];
  const { data: ms } = mids.length ? await db.from("machines").select("name").in("id", mids) : { data: [] };

  const { data: old } = await db.from("client_sheets").select("id, status").eq("user_id", me.id).eq("site_id", site.id).eq("period_start", period_start).maybeSingle();
  if (old?.status === "signed") return json({ error: "already_signed" }, 409);
  const record = { company_id: me.company_id, user_id: me.id, site_id: site.id, period_start, period_end, status: "sent", rows, machines: ms?.map((m) => m.name) ?? [], total_hours: total, sent_at: new Date().toISOString(), sent_to: email || null, sign_token: crypto.randomUUID() };
  const { data: sheet, error } = old
    ? await db.from("client_sheets").update(record).eq("id", old.id).select().single()
    : await db.from("client_sheets").insert(record).select().single();
  if (error) throw error;

  const { data: company } = await db.from("companies").select("name, business_id, address").eq("id", me.company_id).single();
  const link = `${appUrl()}/sign/${sheet.sign_token}`;
  const emailed = email ? await sendMail([email], `Tuntilappu ${fiDate(period_start)}–${fiDate(period_end)} · ${me.full_name}`,
    sheetHtml({ company: company!, site: site.name, client: site.client_name, worker: me.full_name, period_start, period_end, rows, machines: record.machines, total_hours: total, status: "sent" },
      `Hei, ohessa ${company!.name}:n tuntilappu. Tarkista tunnit ja kuittaa alla olevasta linkistä.`, link)) : false;
  return json({ sheet, link, emailed });
}));
