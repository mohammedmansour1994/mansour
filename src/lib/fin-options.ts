import "server-only";
import { createClient } from "@/lib/supabase/server";
import { accLabel, loadGl, type GlAccount } from "@/lib/gl";
import type { Lang } from "@/lib/i18n";

export type Opt = { value: string; label: string };

/** Select options shared by the finance forms. */
export async function finOptions(lang: Lang) {
  const supabase = await createClient();
  const [gl, { data: emps }, { data: parties }, { data: ccs }, { data: vehs }] = await Promise.all([
    loadGl(supabase),
    supabase.from("employees").select("id, full_name_ar, full_name_en, employee_no").neq("status", "terminated").order("full_name_ar").limit(10000),
    supabase.from("parties").select("id, name, name_en, kind").eq("is_active", true).order("name"),
    supabase.from("cost_centers").select("id, code, name_ar, name_en").eq("is_active", true).order("code"),
    supabase.from("vehicles").select("id, plate_no").neq("status", "returned").order("plate_no").limit(10000),
  ]);
  const acc = (a: GlAccount): Opt => ({ value: a.id, label: `${a.code} · ${accLabel(a, lang)}` });
  return {
    gl,
    acc,
    employees: (emps ?? []).map((e) => ({
      value: e.id,
      label: `${e.employee_no ? e.employee_no + " · " : ""}${lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar}`,
    })),
    parties: (parties ?? []).map((p) => ({ value: p.id, label: lang === "en" ? p.name_en || p.name : p.name })),
    costCenters: (ccs ?? []).map((c) => ({ value: c.id, label: `${c.code} · ${lang === "en" ? c.name_en || c.name_ar : c.name_ar}` })),
    vehicles: (vehs ?? []).map((v) => ({ value: v.id, label: v.plate_no })),
    cash: gl.postable.filter((a) => a.is_cash).map(acc),
  };
}

/** Adds the values a saved record already uses when they are no longer offered (a former employee, a stopped party). */
export const withCurrent = (opts: Opt[], used: (Opt | null | undefined)[]): Opt[] => {
  const have = new Set(opts.map((o) => o.value));
  const extra = new Map(used.filter((u): u is Opt => !!u?.value && !have.has(u.value)).map((u) => [u.value, u]));
  return [...extra.values(), ...opts];
};
