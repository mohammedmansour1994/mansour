import { createAdminClient, hasAdminKey } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/alerts";
import { hasAiKey, runDailyReviews } from "@/lib/ai/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Every morning (vercel.json) each AI employee reviews its area, notifies its managers in the app and emails them. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
  if (!hasAdminKey()) return Response.json({ error: "NO_SERVICE_ROLE_KEY" }, { status: 500 });
  if (!hasAiKey()) return Response.json({ error: "NO_AI_KEY" }, { status: 500 });
  return Response.json(await runDailyReviews(createAdminClient(), siteUrl(req)));
}
