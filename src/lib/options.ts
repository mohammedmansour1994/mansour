import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";

/** Select options for company / group / supervisor fields. */
export async function formOptions() {
  const ctx = await getCtx();
  const supabase = await createClient();
  const [{ data: groups }, { data: sups }] = await Promise.all([
    supabase.from("driver_groups").select("id, name").order("name"),
    supabase.from("employees").select("id, full_name_ar").eq("job_type", "supervisor").neq("status", "terminated").order("full_name_ar"),
  ]);
  return {
    company: ctx.companies.map((c) => ({ value: c.id, label: c.name })),
    group: (groups ?? []).map((g) => ({ value: g.id, label: g.name })),
    supervisor: (sups ?? []).map((s) => ({ value: s.id, label: s.full_name_ar })),
  };
}
