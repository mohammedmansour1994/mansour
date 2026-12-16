import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Unread notifications for the signed-in user. Cached per request so the layout and page share one query. */
export const unreadCount = cache(async (userId: string) => {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", userId).is("read_at", null);
  return count ?? 0;
});
