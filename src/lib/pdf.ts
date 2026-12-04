/** Saves a rendered sheet (the .paper element) as a one-page A4 PDF.
 *  On phones it opens the share sheet (Save to Files, Mail, WhatsApp); elsewhere it downloads.
 *  The PDF libraries load only when someone taps the button. */
export async function savePdf(el: HTMLElement, filename: string, footer?: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  // html2canvas can't draw SVG images or repeating gradients, so swap in PNGs on the copy it renders.
  const svgs = new Map<string, string>();
  for (const img of Array.from(el.querySelectorAll("img"))) {
    if (/\.svg(\?|$)/.test(img.src) && !svgs.has(img.src)) svgs.set(img.src, await svgPng(img.src));
  }
  const stripe = stripePng();
  const canvas = await html2canvas(el, {
    scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false,
    onclone: (_doc, c) => {
      c.querySelectorAll("img").forEach((img) => { const png = svgs.get(img.src); if (png) img.src = png; });
      c.querySelectorAll<HTMLElement>(".pstripe").forEach((d) => { d.style.background = `url(${stripe}) repeat-x`; d.style.backgroundSize = "12px 6px"; });
      c.style.boxShadow = "none";
      if (footer) { const f = c.ownerDocument.createElement("div"); f.textContent = footer; f.style.cssText = "font:10px monospace;color:#555;margin-top:12px;word-break:break-all"; c.insertBefore(f, c.querySelector(".pstripe")); }
    },
  });
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const pw = 210, ph = 297, m = 10;
  let w = pw - 2 * m, h = (canvas.height * w) / canvas.width;
  if (h > ph - 2 * m) { h = ph - 2 * m; w = (canvas.width * h) / canvas.height; }
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", (pw - w) / 2, m, w, h);
  const blob = pdf.output("blob");
  const file = new File([blob], filename, { type: "application/pdf" });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

/** "Tuntilappu Hindrik Nelk 1.12.-31.12.2026.pdf" */
export const sheetPdfName = (worker: string, start: string, end: string) => {
  const d = (x: string) => `${+x.slice(8, 10)}.${+x.slice(5, 7)}.${x.slice(0, 4)}`;
  return `Tuntilappu ${worker} ${d(start)}-${d(end)}.pdf`.replace(/[\\/:*?"<>|]/g, "");
};

async function svgPng(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  c.getContext("2d")!.drawImage(img, 0, 0, 256, 256);
  return c.toDataURL("image/png");
}

/** One tile of the yellow/black hazard stripe. */
function stripePng(): string {
  const c = document.createElement("canvas");
  c.width = 24; c.height = 12;
  const g = c.getContext("2d")!;
  g.fillStyle = "#F2E234"; g.fillRect(0, 0, 24, 12);
  g.fillStyle = "#111";
  for (let x = -24; x < 48; x += 24) { g.beginPath(); g.moveTo(x + 12, 0); g.lineTo(x + 24, 0); g.lineTo(x + 12, 12); g.lineTo(x, 12); g.closePath(); g.fill(); }
  return c.toDataURL("image/png");
}
