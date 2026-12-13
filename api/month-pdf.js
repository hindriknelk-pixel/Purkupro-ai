// Monthly timesheet (TUNNILEHT) as a PDF: POST /api/month-pdf, header Authorization: Bearer <sign-in token>,
// JSON body { ym: "YYYY-MM", u: person id or "all" }.
// Anyone gets their own month; office (boss) and developers get anyone in their company, or everyone with u=all.
import { jsPDF } from "jspdf";
import { db, fiDate, q } from "./_sheet.js";

const TASK_ET = { purku: "Lammutus", lajittelu: "Sorteerimine", kuormaus: "Laadimine", huolto: "Masina hooldus", siirto: "Masina transport", halli: "Hallitööd" };
const MONTHS = ["jaanuar", "veebruar", "märts", "aprill", "mai", "juuni", "juuli", "august", "september", "oktoober", "november", "detsember"];
const num = (n) => String(Math.round(Number(n) * 100) / 100).replace(".", ",");
const lastDay = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();

function page(pdf, c, name, ym, es, siteName) {
  const L = 14, R = 196;
  pdf.setFillColor(17, 17, 17); pdf.roundedRect(L, 14, 56, 11, 2, 2, "F");
  pdf.setFillColor(242, 226, 52); pdf.triangle(L, 25, L + 9, 25, L, 18, "F");
  pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(13);
  pdf.text("PURKUPRO", L + 12, 21.8, { charSpace: 0.6 });
  pdf.setTextColor(17, 17, 17); pdf.setFontSize(22); pdf.text("TUNNILEHT", R, 22, { align: "right" });
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(80, 80, 80);
  pdf.text(`${c?.name ?? ""} (${c?.business_id ?? ""}), ${c?.address ?? ""}`, R, 28, { align: "right" });
  pdf.setDrawColor(17, 17, 17); pdf.setLineWidth(0.8); pdf.line(L, 32, R, 32);
  pdf.setFontSize(11); pdf.setTextColor(17, 17, 17);
  pdf.setFont("helvetica", "bold"); pdf.text("Töötaja", L, 40); pdf.text("Kuu", L, 46.5);
  pdf.setFont("helvetica", "normal"); pdf.text(name, L + 24, 40); pdf.text(`${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`, L + 24, 46.5);
  // columns: date, site, task, start-end, break, hours
  const X = [L, L + 22, L + 88, L + 128, L + 156, R];
  let y = 56;
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(9.5);
  ["Kuupäev", "Objekt", "Töö iseloom", "Algus–lõpp", "Paus"].forEach((h, i) => pdf.text(h, X[i], y));
  pdf.text("Tunnid", R, y, { align: "right" });
  y += 2.5; pdf.setLineWidth(0.5); pdf.line(L, y, R, y);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9.5); pdf.setLineWidth(0.15); pdf.setDrawColor(190, 190, 190);
  for (const e of es) {
    if (y > 268) { pdf.addPage(); y = 20; }
    y += 5.6;
    pdf.text(`${+e.work_date.slice(8)}.${+e.work_date.slice(5, 7)}.`, X[0], y);
    pdf.text(pdf.splitTextToSize(siteName(e.site_id), X[2] - X[1] - 3)[0] ?? "", X[1], y);
    pdf.text(TASK_ET[e.task] ?? String(e.task ?? ""), X[2], y);
    pdf.text(`${String(e.start_time).slice(0, 5)}–${String(e.end_time).slice(0, 5)}`, X[3], y);
    pdf.text(e.break_min ? `${e.break_min} min` : "", X[4], y);
    pdf.text(num(e.paid_hours), R, y, { align: "right" });
    y += 2; pdf.line(L, y, R, y);
  }
  if (!es.length) { y += 7; pdf.setTextColor(120, 120, 120); pdf.text("Sel kuul tunde ei ole.", L, y); pdf.setTextColor(17, 17, 17); }
  y += 8;
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(12);
  pdf.text("Kokku", R - 30, y, { align: "right" }); pdf.text(num(es.reduce((a, e) => a + Number(e.paid_hours), 0)), R, y, { align: "right" });
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(80, 80, 80);
  pdf.text(`${es.length} tööpäeva`, L, y);
  const sy = 286;
  pdf.setFillColor(242, 226, 52); pdf.rect(L, sy, R - L, 3, "F");
  pdf.setFillColor(17, 17, 17);
  for (let x = L; x < R; x += 6) pdf.triangle(x, sy + 3, x + 3, sy, Math.min(x + 3, R), sy + 3, "F");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Use the button in the app");
  const d = db();
  if (!d) return res.status(503).send("Not set up");
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const ym = String(b.ym || ""), u = String(b.u || "");
    if (!/^\d{4}-\d{2}$/.test(ym) || !(u === "all" || /^[0-9a-f-]{36}$/i.test(u))) return res.status(400).send("Bad request");
    const at = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const who = at ? await d.user(at) : null;
    if (!who?.id) return res.status(401).send("Sign in again in the app, then try again.");
    const [me] = await d.rest(`profiles?id=eq.${q(who.id)}&select=id,company_id,role,is_dev`);
    if (!me) return res.status(403).send("No access");
    const office = me.role === "boss" || me.is_dev;
    if (!office && u !== me.id) return res.status(403).send("Only the office can download other people's timesheets.");
    const cid = q(me.company_id);
    const [people, [c], sites, es] = await Promise.all([
      d.rest(`profiles?company_id=eq.${cid}&select=id,full_name&order=full_name`),
      d.rest(`companies?id=eq.${cid}&select=name,business_id,address`),
      d.rest(`sites?company_id=eq.${cid}&select=id,name`),
      d.rest(`day_entries?company_id=eq.${cid}&work_date=gte.${ym}-01&work_date=lte.${ym}-${String(lastDay(ym)).padStart(2, "0")}&select=*&order=work_date`),
    ]);
    const siteName = (id) => sites.find((s) => s.id === id)?.name ?? "";
    const list = u === "all" ? people.filter((p) => es.some((e) => e.user_id === p.id)) : people.filter((p) => p.id === u);
    if (!list.length) return res.status(404).send(u === "all" ? "No hours this month." : "Person not found");
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    list.forEach((p, i) => {
      if (i) pdf.addPage();
      page(pdf, c, p.full_name, ym, es.filter((e) => e.user_id === p.id), siteName);
    });
    const name = `Tunnileht ${u === "all" ? "kõik" : list[0].full_name} ${ym}.pdf`.replace(/[\\/:*?"<>|]/g, "");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).send(Buffer.from(pdf.output("arraybuffer")));
  } catch (e) {
    return res.status(500).send("Error: " + (e?.message || e));
  }
}
