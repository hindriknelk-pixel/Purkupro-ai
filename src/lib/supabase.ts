import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
export const configured = Boolean(url && key);
export const sb = createClient(url || "http://localhost:54321", key || "missing", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Call one of our edge functions. Works without login too (client signing page). */
const VERCEL_FNS = new Set(["send-sheet", "sign-sheet"]);

export async function fn<T = unknown>(name: string, body?: unknown, method: "POST" | "GET" = "POST", query = ""): Promise<T> {
  const { data: s } = await sb.auth.getSession();
  // These run as Vercel routes (/api/...); the rest are Supabase edge functions.
  const target = VERCEL_FNS.has(name) ? `/api/${name}${query}` : `${url}/functions/v1/${name}${query}`;
  const r = await fetch(target, {
    method,
    headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${s.session?.access_token ?? key}` },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { code: j.error, status: r.status });
  return j as T;
}

/** Signed URL for a private photo (valid one hour). */
const urlCache = new Map<string, string>();
export async function photoUrl(path: string) {
  if (urlCache.has(path)) return urlCache.get(path)!;
  const { data } = await sb.storage.from("photos").createSignedUrl(path, 3600);
  if (data?.signedUrl) urlCache.set(path, data.signedUrl);
  return data?.signedUrl ?? "";
}

export async function uploadPhoto(companyId: string, blob: Blob) {
  const path = `${companyId}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  return path;
}

/** The id for a site name someone typed: reuses a site with the same name, else adds
 *  it as pending for the office to complete. Call reload() afterwards. */
export async function typedSiteId(typed: string, sites: { id: string; name: string }[], companyId: string): Promise<string> {
  const name = typed.trim().replace(/\s+/g, " ");
  const same = sites.find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return same.id;
  const { data, error } = await sb.from("sites").insert({ company_id: companyId, name, pending: true }).select("id").single();
  if (error || !data) throw error ?? new Error("add site");
  return data.id;
}

/** A realtime channel with a unique name. supabase-js hands back the existing
 *  channel when a name is reused, and adding listeners to an already
 *  subscribed channel throws, which crashed the app when two screens listened
 *  to the same table. */
export const liveChannel = (name: string) => sb.channel(`${name}-${crypto.randomUUID()}`);
