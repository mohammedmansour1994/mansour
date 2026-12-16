import { createAdminClient, hasAdminKey } from "@/lib/supabase/server";
import { runAlerts, siteUrl } from "@/lib/alerts";

export const dynamic = "force-dynamic";

/** Called once a day by Vercel Cron (see vercel.json). Vercel sends the CRON_SECRET as a bearer token. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
  if (!hasAdminKey()) return Response.json({ error: "NO_SERVICE_ROLE_KEY" }, { status: 500 });
  const result = await runAlerts(createAdminClient(), siteUrl(req));
  return Response.json(result);
}
