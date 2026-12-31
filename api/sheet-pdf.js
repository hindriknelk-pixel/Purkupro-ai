// The client sheet as a real PDF file: GET /api/sheet-pdf?token=...
// A plain link, so it works in every browser, also inside WhatsApp or mail apps.
import { jsPDF } from "jspdf";
import { db, fiDate, loadSheet, machineLines, rowMachine } from "./_sheet.js";

const num = (n) => String(Math.round(Number(n) * 10) / 10).replace(".", ",");

export function sheetPdf(s) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const L = 18, R = 192;
  // header: black PURKUPRO plate with yellow corner, title right
  pdf.setFillColor(17, 17, 17); pdf.roundedRect(L, 16, 56, 11, 2, 2, "F");
  pdf.setFillColor(242, 226, 52); pdf.triangle(L, 27, L + 9, 27, L, 20, "F");
  pdf.setTextColor(255, 255, 255); pdf.setFont("helvetica", "bold"); pdf.setFontSize(13);
  pdf.text("PURKUPRO", L + 12, 23.8, { charSpace: 0.6 });
  pdf.setTextColor(17, 17, 17); pdf.setFontSize(22); pdf.text("TUNTILAPPU", R, 24, { align: "right" });
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(80, 80, 80);
  pdf.text(`${s.company.name} (${s.company.business_id ?? ""}), ${s.company.address ?? ""}`, R, 30, { align: "right" });
  pdf.setDrawColor(17, 17, 17); pdf.setLineWidth(0.8); pdf.line(L, 34, R, 34);
  // site / worker / period
  let y = 42;
  pdf.setFontSize(11); pdf.setTextColor(17, 17, 17);
  for (const [k, v] of [["Työmaa", s.site], ["Työntekijä", s.worker], ["Jakso", `${fiDate(s.period_start)} – ${fiDate(s.period_end)}`]]) {
    pdf.setFont("helvetica", "bold"); pdf.text(k, L, y);
    pdf.setFont("helvetica", "normal"); pdf.text(String(v ?? ""), L + 30, y);
    y += 6.5;
  }
  pdf.setLineWidth(0.3); pdf.line(L, y - 2, R, y - 2);
  // rows
  y += 5;
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(10);
  const perDay = (s.rows || []).some((r) => rowMachine(s, r)), M = L + 92; // machine column
  if (perDay) pdf.text("Kone", M, y);
  pdf.text("PVM", L, y); pdf.text("Työtehtävä", L + 30, y); pdf.text("Työtunnit", R, y, { align: "right" });
  y += 2.5; pdf.setLineWidth(0.5); pdf.line(L, y, R, y);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(10.5); pdf.setLineWidth(0.15); pdf.setDrawColor(190, 190, 190);
  for (const r of s.rows || []) {
    if (y > 250) { pdf.addPage(); y = 20; }
    y += 6.5;
    pdf.text(`${+r.date.slice(8)}.${+r.date.slice(5, 7)}.`, L, y);
    const task = perDay ? pdf.splitTextToSize(String(r.task ?? ""), 58) : [String(r.task ?? "").slice(0, 70)];
    const mach = perDay ? pdf.splitTextToSize(rowMachine(s, r), 58) : [];
    pdf.text(task, L + 30, y);
    if (mach.length) pdf.text(mach, M, y);
    pdf.text(num(r.hours), R, y, { align: "right" });
    y += 2.5 + (Math.max(task.length, mach.length) - 1) * 4.5; pdf.line(L, y, R, y);
  }
  y += 8;
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(12);
  pdf.text("Yhteensä", R - 30, y, { align: "right" }); pdf.text(num(s.total_hours), R, y, { align: "right" });
  if (s.machines?.length) {
    const lines = machineLines(s), h = 3 + lines.length * 6;
    y += 7; if (y + h > 282) { pdf.addPage(); y = 20; }
    pdf.setFillColor(251, 246, 184); pdf.rect(L, y, R - L, h, "F");
    pdf.setFillColor(17, 17, 17); pdf.rect(L, y, 1.2, h, "F");
    pdf.setFontSize(10);
    lines.forEach(([k, v], i) => {
      pdf.setFont("helvetica", "bold"); pdf.text(k, L + 4, y + 6 + i * 6);
      const w = pdf.getTextWidth(k);
      pdf.setFont("helvetica", "normal"); pdf.text(v, L + 6 + w, y + 6 + i * 6);
    });
    y += h;
  }
  // client and signature
  y += 8; if (y > 240) { pdf.addPage(); y = 20; }
  pdf.setDrawColor(17, 17, 17); pdf.setLineWidth(0.6); pdf.line(L, y, R, y);
  const mid = (L + R) / 2;
  pdf.setLineWidth(0.3); pdf.line(mid, y, mid, y + 30);
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(11);
  pdf.text("Tilaaja", L + 1, y + 6); pdf.text("Kuittaus", mid + 3, y + 6);
  pdf.setFont("helvetica", "normal"); pdf.text(String(s.client ?? ""), L + 1, y + 12);
  if (s.status === "signed") {
    if (s.signature_png?.startsWith("data:image/png")) {
      try { pdf.addImage(s.signature_png, "PNG", mid + 3, y + 8, 50, 14); } catch { /* bad image: name and time still show */ }
    }
    pdf.setFontSize(9);
    const at = s.signed_at ? new Date(s.signed_at).toLocaleString("fi-FI", { timeZone: "Europe/Helsinki" }) : "";
    pdf.text(`${s.signed_name ?? ""}, ${at}`, mid + 3, y + 27);
    pdf.setFont("courier", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(90, 90, 90);
    pdf.text(`Kuittauksen tunniste / Signature ID: ${s.signature_hash ?? ""}`, L, y + 38);
  }
  // hazard stripe at the bottom
  const sy = 284;
  pdf.setFillColor(242, 226, 52); pdf.rect(L, sy, R - L, 3, "F");
  pdf.setFillColor(17, 17, 17);
  for (let x = L; x < R; x += 6) pdf.triangle(x, sy + 3, x + 3, sy, Math.min(x + 3, R), sy + 3, "F");
  return pdf;
}

export default async function handler(req, res) {
  const d = db();
  if (!d) return res.status(503).send("Not set up");
  try {
    const x = await loadSheet(d, String(req.query?.token || ""));
    if (!x) return res.status(404).send("Sheet not found");
    const v = x.view;
    const name = `Tuntilappu ${v.worker} ${fiDate(v.period_start)}-${fiDate(v.period_end)}.pdf`.replace(/[\\/:*?"<>|]/g, "");
    const buf = Buffer.from(sheetPdf(v).output("arraybuffer"));
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${req.query?.dl ? "attachment" : "inline"}; filename="${name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).send(buf);
  } catch (e) {
    return res.status(500).send("Error: " + (e?.message || e));
  }
}
