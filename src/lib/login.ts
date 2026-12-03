// People without email sign in with their phone number and a password. Supabase
// needs an email, so a phone number becomes a hidden placeholder address.
// Keep in step with api/add-person.js.
export const PHONE_DOMAIN = "tel.purkupro.fi";

/** Digits of a phone number with country code, or null. "0…" is read as Finnish (+358). */
export function phoneDigits(s: string): string | null {
  // Pasted numbers can carry invisible marks, no-break spaces or a wide "＋"; only letters or @ make it not a phone.
  const raw = s.normalize("NFKC").replace(/[^\p{L}\p{N}+@]/gu, "");
  if (!raw || /[\p{L}@]/u.test(raw)) return null;
  let d = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) { /* already international */ }
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "358" + d.slice(1);
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** What to sign in with: the email itself, or the placeholder for a phone number. */
export function loginEmail(s: string): string | null {
  const v = s.trim().toLowerCase();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return v;
  const d = phoneDigits(s);
  return d ? `${d}@${PHONE_DOMAIN}` : null;
}

/** How to show a login to people: "+358401234567" for phone logins, else the email. */
export function showLogin(email: string): string {
  return email.endsWith("@" + PHONE_DOMAIN) ? "+" + email.split("@")[0] : email;
}
