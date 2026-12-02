import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.80.0";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Service-role client: bypasses row level security, so every function checks access itself. */
export const admin = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

export type Caller = { id: string; company_id: string; role: "laborer" | "worker" | "mechanic" | "boss"; full_name: string; lang: string };

/** Who is calling, from their login token. Throws a Response on failure. */
export async function caller(req: Request, db: SupabaseClient): Promise<Caller> {
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) throw json({ error: "not_signed_in" }, 401);
  const { data: p } = await db.from("profiles").select("id, company_id, role, full_name, lang, active").eq("id", u.user.id).single();
  if (!p || !p.active) throw json({ error: "no_profile" }, 403);
  return p as Caller;
}

export const LANG: Record<string, string> = { fi: "Finnish", et: "Estonian", en: "English", ru: "Russian" };

/** Send an email with Resend. Returns false when email is not configured. */
export async function sendMail(to: string[], subject: string, html: string): Promise<boolean> {
  const key = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("MAIL_FROM");
  if (!key || !from) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!r.ok) console.error("mail failed", r.status, await r.text());
  return r.ok;
}

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const handle = (fn: (req: Request) => Promise<Response>) => async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    return await fn(req);
  } catch (e) {
    if (e instanceof Response) return e;
    console.error(e);
    return json({ error: "server_error" }, 500);
  }
};
