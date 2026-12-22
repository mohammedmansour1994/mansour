import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Ctx } from "@/lib/auth";

/** ISO date (YYYY-MM-DD) `days` from today. */
export function dateInDays(days: number) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

export type ExpiryItem = { label: string; who: string; href: string; date: string };

const EMP_FIELDS: [string, string][] = [
  ["residency_expiry", "إقامة"],
  ["civil_id_expiry", "بطاقة مدنية"],
  ["passport_expiry", "جواز"],
  ["work_permit_expiry", "إذن عمل"],
  ["health_insurance_expiry", "ضمان صحي"],
  ["license_expiry", "رخصة قيادة"],
];
const VEH_FIELDS: [string, string][] = [
  ["registration_expiry", "استمارة"],
  ["insurance_expiry", "تأمين سيارة"],
  ["rent_end", "عقد إيجار سيارة"],
];

/** Everything that expires within `days` (including already expired), soonest first. */
export async function upcomingExpiries(ctx: Ctx, days = 30): Promise<ExpiryItem[]> {
  const supabase = await createClient();
  const limit = dateInDays(days);
  const items: ExpiryItem[] = [];

  const employees = async () => {
    if (!ctx.can("hr", "view")) return;
    const { data } = await supabase
      .from("employees")
      .select(`id, full_name_ar, ${EMP_FIELDS.map((f) => f[0]).join(", ")}`)
      .neq("status", "terminated")
      .or(EMP_FIELDS.map(([f]) => `${f}.lte.${limit}`).join(","));
    for (const e of (data ?? []) as unknown as Record<string, string | null>[])
      for (const [f, l] of EMP_FIELDS)
        if (e[f] && e[f]! <= limit) items.push({ label: l, who: e.full_name_ar!, href: `/employees/${e.id}`, date: e[f]! });
  };
  const vehicles = async () => {
    if (!ctx.can("fleet", "view")) return;
    const { data } = await supabase
      .from("vehicles")
      .select(`id, plate_no, ${VEH_FIELDS.map((f) => f[0]).join(", ")}`)
      .neq("status", "returned")
      .or(VEH_FIELDS.map(([f]) => `${f}.lte.${limit}`).join(","));
    for (const v of (data ?? []) as unknown as Record<string, string | null>[])
      for (const [f, l] of VEH_FIELDS)
        if (v[f] && v[f]! <= limit) items.push({ label: l, who: `سيارة ${v.plate_no}`, href: `/vehicles/${v.id}`, date: v[f]! });
  };
  const documents = async () => {
    if (!ctx.can("documents", "view")) return;
    const { data } = await supabase
      .from("documents")
      .select("id, doc_type, entity_type, entity_id, expiry_date")
      .lte("expiry_date", limit);
    for (const d of data ?? [])
      items.push({
        label: d.doc_type,
        who: "مستند",
        href: d.entity_type === "employee" ? `/employees/${d.entity_id}` : d.entity_type === "vehicle" ? `/vehicles/${d.entity_id}` : `/companies/${d.entity_id}`,
        date: d.expiry_date!,
      });
  };
  await Promise.all([employees(), vehicles(), documents()]);
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
