import type { Lang } from "./strings";

export const pad = (n: number) => String(n).padStart(2, "0");
export const dk = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const pk = (k: string) => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
export const today = () => dk(new Date());
export const ymOf = (k: string) => k.slice(0, 7);
export const lastDay = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
export const ymAdd = (ym: string, n: number) => {
  const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const isWeekday = (k: string) => {
  const g = pk(k).getDay();
  return g > 0 && g < 6;
};
const mins = (t: string) => {
  const [x, y] = t.split(":");
  return +x * 60 + +y;
};
/** Paid hours from start/end/break, rounded to half hours. */
export const hoursOf = (a: string, b: string, br: number) => Math.max(0, Math.round(((mins(b) - mins(a) - br) / 60) * 2) / 2);

export const locale = (l: Lang) => (l === "en" ? "en-GB" : l === "vro" ? "et" : l);
export const fmt = (n: number, l: Lang) => (Math.round(n * 10) / 10).toLocaleString(locale(l), { maximumFractionDigits: 1 });
export const dname = (k: string, l: Lang, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale(l), o).format(pk(k));
export const mname = (ym: string, l: Lang) => new Intl.DateTimeFormat(locale(l), { month: "long", year: "numeric" }).format(pk(ym + "-01"));
export const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const shortDate = (k: string) => `${+k.slice(8, 10)}.${+k.slice(5, 7)}.`;

export type Period = { a: number; b: number };
export const periods = (signPeriod: string, ym: string): Period[] =>
  signPeriod === "half" ? [{ a: 1, b: 15 }, { a: 16, b: lastDay(ym) }] : [{ a: 1, b: lastDay(ym) }];
export const perStart = (ym: string, p: Period) => `${ym}-${pad(p.a)}`;
export const perEnd = (ym: string, p: Period) => `${ym}-${pad(p.b)}`;
export const perLbl = (start: string, end: string) => `${+start.slice(8)}.–${+end.slice(8)}.${+end.slice(5, 7)}.${end.slice(0, 4)}`;
export const initials = (n: string) => n.split(" ").map((x) => x[0]).slice(0, 2).join("");

/** Downscale a photo before upload. */
export async function shrink(file: File, max = 1400): Promise<Blob> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise((r, j) => {
    img.onload = r;
    img.onerror = j;
    img.src = url;
  });
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * s);
  c.height = Math.round(img.height * s);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.8));
}
export const blobToBase64 = (b: Blob) =>
  new Promise<string>((r) => {
    const fr = new FileReader();
    fr.onload = () => r(String(fr.result).split(",")[1]);
    fr.readAsDataURL(b);
  });
