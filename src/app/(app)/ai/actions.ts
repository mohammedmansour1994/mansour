"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getCtx } from "@/lib/auth";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/alerts";
import { hasAiKey, runDailyReviews } from "@/lib/ai/run";
import { agentById, type AgentId } from "@/lib/ai/agents";

/** "Run the morning review now": the general manager or system admin can trigger it by hand. */
export async function runReviewNow(fd: FormData) {
  const ctx = await getCtx();
  if (ctx.profile.role !== "gm" && ctx.profile.role !== "sys_admin") redirect("/ai?error=" + encodeURIComponent("للمدير العام ومدير النظام فقط"));
  if (!hasAiKey()) redirect("/ai?error=" + encodeURIComponent("مفتاح ANTHROPIC_API_KEY غير مضاف في Vercel"));
  if (!hasAdminKey()) redirect("/ai?error=" + encodeURIComponent("مفتاح SUPABASE_SERVICE_ROLE_KEY غير مضاف في Vercel"));
  if (!ctx.company) redirect("/select-company");
  const one = agentById(String(fd.get("agent") ?? ""));
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  await runDailyReviews(createAdminClient(ctx.company!.id), ctx.company!, siteUrl() || origin, one ? [one.id as AgentId] : undefined);
  redirect("/ai?ok=review" + (one ? `&agent=${one.id}` : ""));
}
