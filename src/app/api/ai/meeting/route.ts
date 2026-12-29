import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getLang } from "@/lib/i18n";
import { siteUrl } from "@/lib/alerts";
import { agentById, type AgentId } from "@/lib/ai/agents";
import { canAct, canUseAgent, hasAiKey, meetingMinutes, meetingTurn, type MeetingLine } from "@/lib/ai/run";
import { AGENT_AUDIENCE, logActivity, notifyRoles } from "@/lib/ai/actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Meeting room. Body: { topic, attendees, lines, step }.
 * step = an agent id (that AI employee speaks), "minutes" (write the minutes) or "send" (send the minutes as notifications).
 * The page calls one step at a time, so each answer appears as soon as it is ready.
 */
export async function POST(req: Request) {
  const ctx = await getCtx();
  if (!hasAiKey()) return Response.json({ error: "NO_AI_KEY" }, { status: 503 });
  const b = (await req.json().catch(() => null)) as { topic?: string; attendees?: string[]; lines?: MeetingLine[]; step?: string; minutes?: string } | null;
  const topic = String(b?.topic ?? "").trim().slice(0, 2000);
  const attendees = [...new Set(b?.attendees ?? [])].filter((x) => agentById(x) && canUseAgent(ctx, x as AgentId)) as AgentId[];
  if (!topic || !attendees.length) return Response.json({ error: "BAD_REQUEST" }, { status: 400 });
  const lines = (b?.lines ?? [])
    .filter((l) => (l.agent === "chair" || attendees.includes(l.agent as AgentId)) && typeof l.content === "string")
    .slice(-40)
    .map((l) => ({ agent: l.agent, content: l.content.slice(0, 4000) }));
  try {
    if (b?.step === "minutes") return Response.json({ minutes: await meetingMinutes(topic, lines, ctx.profile.full_name ?? "المدير", ctx.company?.name ?? "مجموعة دليفري أند مور") });
    if (b?.step === "send") {
      if (!canAct(ctx, attendees[0])) return Response.json({ error: "FORBIDDEN" }, { status: 403 });
      const minutes = String(b.minutes ?? "").slice(0, 6000);
      if (!minutes) return Response.json({ error: "BAD_REQUEST" }, { status: 400 });
      const roles = [...new Set(attendees.flatMap((a) => AGENT_AUDIENCE[a]))];
      const r = await notifyRoles(ctx.company, attendees[0], roles, [ctx.profile.id], `محضر اجتماع: ${topic.slice(0, 80)}`, minutes, "/ai/meeting");
      await logActivity({ agent: attendees[0], kind: "meeting", summary: `اجتماع: ${topic.slice(0, 200)}`, details: { report: minutes, attendees }, company: ctx.company, actor: ctx.profile.id });
      return Response.json(r);
    }
    const agent = agentById(b?.step ?? "");
    if (!agent || !attendees.includes(agent.id)) return Response.json({ error: "BAD_REQUEST" }, { status: 400 });
    const reply = await meetingTurn(await createClient(), ctx, agent.id, topic, lines, attendees, await getLang(), siteUrl(req));
    return Response.json({ reply });
  } catch (e) {
    console.error("ai meeting", e);
    return Response.json({ error: (e as Error).message.slice(0, 300) }, { status: 500 });
  }
}
