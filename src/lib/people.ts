import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Display names for user ids (requester, reviewer, approver…), readable by any signed-in user. */
export async function peopleNames(supabase: SupabaseClient, ids: (string | null | undefined)[]) {
  const clean = [...new Set(ids.filter(Boolean))] as string[];
  const m = new Map<string, string>();
  if (!clean.length) return m;
  const { data } = await supabase.rpc("people_names", { p_ids: clean });
  for (const r of (data ?? []) as { id: string; full_name: string }[]) m.set(r.id, r.full_name);
  return m;
}
