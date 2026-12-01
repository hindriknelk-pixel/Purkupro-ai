// Translates one chat message into the reader's app language.
import { admin, caller, handle, json, LANG } from "../_shared/util.ts";
import { ask } from "../_shared/claude.ts";

Deno.serve(handle(async (req) => {
  const db = admin();
  await caller(req, db);
  const { text, lang } = await req.json();
  if (!text?.trim() || !LANG[lang]) return json({ error: "bad_request" }, 400);
  const out = await ask(
    `You translate short messages from a demolition company's work chat into ${LANG[lang]}. Keep it short and natural. Keep names, numbers, addresses and machine codes as they are. Reply with only the translation.`,
    [{ role: "user", content: text.slice(0, 4000) }],
    "low",
    1000,
  );
  return out ? json({ text: out }) : json({ error: "refused" }, 422);
}));
