import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Latest notifications for the bell. */
export async function GET() {
  const ctx = await getCtx();
  const sb = await createClient();
  const [{ data }, { count }] = await Promise.all([
    sb.from("notifications").select("id, title, body, link, created_at, read_at").eq("user_id", ctx.profile.id).order("created_at", { ascending: false }).limit(12),
    sb.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", ctx.profile.id).is("read_at", null),
  ]);
  return Response.json({ unread: count ?? 0, items: data ?? [] });
}

/** Mark one (body { id }) or all notifications as read. */
export async function POST(req: Request) {
  const ctx = await getCtx();
  const sb = await createClient();
  const body = (await req.json().catch(() => ({}))) as { id?: number };
  let q = sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", ctx.profile.id).is("read_at", null);
  if (body.id) q = q.eq("id", Number(body.id));
  const { error } = await q;
  return Response.json({ ok: !error });
}
