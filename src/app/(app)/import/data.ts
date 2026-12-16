import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Ctx } from "@/lib/auth";
import type { Lookups } from "@/lib/import";

/** Companies and groups the person can see, used to turn names in the sheet into records. */
export async function loadLookups(ctx: Ctx): Promise<Lookups> {
  const supabase = await createClient();
  const { data: groups } = await supabase.from("driver_groups").select("id, name, company_id").limit(5000);
  return {
    companies: ctx.companies.map((c) => ({ id: c.id, name: c.name })),
    groups: (groups ?? []) as Lookups["groups"],
  };
}
