import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getLang } from "@/lib/i18n";
import { siteUrl } from "@/lib/alerts";
import { agentById, type AgentId } from "@/lib/ai/agents";
import { canUseAgent, chat, hasAiKey, type ChatTurn } from "@/lib/ai/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** One message to an AI employee. Body: { agent, messages: [{ role, content }] }. */
export async function POST(req: Request) {
  const ctx = await getCtx();
  if (!hasAiKey()) return Response.json({ error: "NO_AI_KEY" }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { agent?: string; messages?: ChatTurn[] } | null;
  const agent = agentById(body?.agent ?? "");
  if (!agent || !canUseAgent(ctx, agent.id as AgentId)) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  const history = (body?.messages ?? []).filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim());
  if (!history.length || history[history.length - 1].role !== "user") return Response.json({ error: "BAD_REQUEST" }, { status: 400 });
  // the conversation must start with the person
  while (history.length && history[0].role !== "user") history.shift();
  try {
    const reply = await chat(await createClient(), ctx, agent.id, history, await getLang(), siteUrl(req));
    return Response.json({ reply });
  } catch (e) {
    console.error("ai chat", e);
    return Response.json({ error: (e as Error).message.slice(0, 300) }, { status: 500 });
  }
}
