import { createAdminClient, hasAdminKey } from "@/lib/supabase/server";
import { runAlerts, siteUrl } from "@/lib/alerts";

export const dynamic = "force-dynamic";

/** Called once a day by Vercel Cron (see vercel.json). Vercel sends the CRON_SECRET as a bearer token. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("unauthorized", { status: 401 });
  if (!hasAdminKey()) return Response.json({ error: "NO_SERVICE_ROLE_KEY" }, { status: 500 });
  // one message per company, so their data is never mixed
  const { data: companies } = await createAdminClient().from("companies").select("id, name");
  const result: Record<string, unknown> = {};
  for (const c of companies ?? []) result[c.name] = await runAlerts(createAdminClient(c.id), c, siteUrl(req));
  return Response.json(result);
}
