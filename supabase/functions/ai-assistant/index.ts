// Repair assistant for one machine. Reads the machine's history and team
// notes from the database, so what one operator learns helps the next one.
import { admin, caller, handle, json, LANG } from "../_shared/util.ts";
import { ask } from "../_shared/claude.ts";

const SEV: Record<string, string> = { ok: "still works", lim: "limited use", stop: "machine stopped" };

Deno.serve(handle(async (req) => {
  const db = admin(), me = await caller(req, db);
  if (me.role === "laborer") return json({ error: "forbidden" }, 403);   // regular workers have no machine access
  const { machine_id, question, image_base64, image_type, lang } = await req.json();
  if (!machine_id || !question?.trim()) return json({ error: "bad_request" }, 400);

  const { data: m } = await db.from("machines").select("*").eq("id", machine_id).eq("company_id", me.company_id).single();
  if (!m) return json({ error: "not_found" }, 404);
  const [{ data: issues }, { data: notes }, { data: history }, { data: people }] = await Promise.all([
    db.from("issues").select("*").eq("machine_id", m.id).order("created_at").limit(60),
    db.from("machine_notes").select("*").eq("machine_id", m.id).order("created_at").limit(80),
    db.from("ai_messages").select("role, content").eq("machine_id", m.id).order("created_at", { ascending: false }).limit(10),
    db.from("profiles").select("id, full_name, role").eq("company_id", me.company_id),
  ]);
  const name = (id: string | null) => people?.find((p) => p.id === id)?.full_name ?? "?";
  const mechanic = people?.find((p) => p.role === "mechanic")?.full_name ?? "the mechanic";
  const day = (t: string) => t?.slice(0, 10);

  const system = `You are the repair assistant inside PurkuPro AI, the app of a demolition company in Finland. You help machine operators and the mechanic find and fix problems on one specific machine. The person asking is ${me.full_name} (${me.role}).
Use the machine's own history and notes below. If something similar happened before on this machine, say so and what fixed it. Give practical numbered checks from simplest to hardest. Safety first: attachment on the ground, engine off, hydraulic pressure released, lock-out before touching hydraulics. Say clearly when to stop the machine and call ${mechanic} or the dealer. If unsure, say what to check rather than guessing. Keep it short enough to read on a phone at a site. Plain text, no markdown headings or bold. Reply in ${LANG[lang] ?? LANG[me.lang] ?? "Finnish"} unless the person writes in another language, then use theirs.

MACHINE: ${m.code} ${m.name}, ${m.type ?? ""}, year ${m.year ?? "?"}, serial ${m.serial ?? "?"}, hour meter ${m.hours} h, last service at ${m.last_service_hours} h, service interval ${m.service_every} h.
REPAIR HISTORY:
${issues?.map((i) => `- ${day(i.created_at)} reported by ${name(i.reported_by)} (${SEV[i.severity]}, ${i.status}): ${i.text}${i.fix_note ? ` | FIX by ${name(i.fixed_by)} ${day(i.fixed_at)}: ${i.fix_note}` : ""}`).join("\n") || "none"}
TEAM NOTES:
${notes?.map((n) => `- ${day(n.created_at)} ${name(n.author_id)}: ${n.text}`).join("\n") || "none"}`;

  const content: unknown[] = [];
  if (image_base64) content.push({ type: "image", source: { type: "base64", media_type: image_type || "image/jpeg", data: image_base64 } });
  content.push({ type: "text", text: question.trim() });
  // deno-lint-ignore no-explicit-any
  const messages: any[] = (history ?? []).reverse().map((h) => ({ role: h.role, content: h.content }));
  // the API needs the conversation to start with the user
  while (messages.length && messages[0].role !== "user") messages.shift();
  messages.push({ role: "user", content });

  await db.from("ai_messages").insert({ company_id: me.company_id, machine_id: m.id, author_id: me.id, role: "user", content: question.trim() });
  const answer = await ask(system, messages);
  if (!answer) return json({ error: "refused" }, 422);
  const { data: saved } = await db.from("ai_messages")
    .insert({ company_id: me.company_id, machine_id: m.id, author_id: null, role: "assistant", content: answer })
    .select().single();
  return json({ answer, message: saved });
}));
