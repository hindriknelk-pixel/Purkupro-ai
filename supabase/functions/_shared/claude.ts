import Anthropic from "npm:@anthropic-ai/sdk@1.9.0";

const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
export const MODEL = "claude-opus-5-5";

type Msg = Anthropic.Beta.Messages.BetaMessageParam;

/** One Claude call. Falls back to another model on a policy decline. Returns the reply text. */
export async function ask(system: string, messages: Msg[], effort: "low" | "medium" = "medium", maxTokens = 4000) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system,
    messages,
    output_config: { effort },
    betas: ["server-side-fallback-2026-07-01"],
    // deno-lint-ignore no-explicit-any
    fallbacks: "default" as any,
  });
  if (res.stop_reason === "refusal") return null;
  return res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n").trim();
}
