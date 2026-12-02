// Office adds a person: sends them an email invite and creates their profile.
import { admin, caller, handle, json } from "../_shared/util.ts";
import { appUrl } from "../_shared/sheet.ts";

Deno.serve(handle(async (req) => {
  const db = admin(), me = await caller(req, db);
  if (me.role !== "boss") return json({ error: "forbidden" }, 403);
  const { email, full_name, role, lang } = await req.json();
  if (!/^\S+@\S+\.\S+$/.test(email || "") || !full_name?.trim() || !["laborer", "worker", "mechanic", "boss"].includes(role)) return json({ error: "bad_request" }, 400);
  const { data, error } = await db.auth.admin.inviteUserByEmail(email.trim().toLowerCase(), { redirectTo: appUrl() || undefined });
  if (error || !data.user) return json({ error: error?.message ?? "invite_failed" }, 400);
  const { error: e2 } = await db.from("profiles").insert({ id: data.user.id, company_id: me.company_id, full_name: full_name.trim(), role, lang: ["fi", "et", "en", "ru"].includes(lang) ? lang : "fi" });
  if (e2) return json({ error: e2.message }, 400);
  return json({ ok: true });
}));
