import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/supabase/config";
import { builtInColor, builtInLogo } from "@/lib/company-brand";

export type Partner = { id?: string; code: string | null; name: string; name_en: string | null; logo: string | null; color: string | null; onLogin?: boolean };

export const logoUrl = (path: string | null | undefined) =>
  path ? `${SUPABASE_URL}/storage/v1/object/public/branding/${path.split("/").map(encodeURIComponent).join("/")}` : null;

/** Logos of the parent company and the platforms / partners, for the signed-in screens. */
export const getBranding = cache(async () => {
  const supabase = await createClient();
  const [{ data: companies }, { data: parties }] = await Promise.all([
    supabase.from("companies").select("id, name, name_en, is_parent, logo_path, brand_color").order("is_parent", { ascending: false }),
    supabase.from("parties").select("id, code, name, name_en, kind, logo_path, brand_color, show_on_login").eq("is_active", true).eq("kind", "platform").order("name"),
  ]);
  const companyLogo = new Map((companies ?? []).map((c) => [c.id, logoUrl(c.logo_path) ?? builtInLogo(c.id)]));
  const companyColor = new Map((companies ?? []).map((c) => [c.id, c.brand_color ?? builtInColor(c.id)]));
  const parent = (companies ?? []).find((c) => c.is_parent) ?? (companies ?? [])[0];
  const partners: Partner[] = (parties ?? []).map((p) => ({
    id: p.id, code: p.code, name: p.name, name_en: p.name_en, logo: logoUrl(p.logo_path), color: p.brand_color, onLogin: p.show_on_login,
  }));
  return { parentLogo: parent ? companyLogo.get(parent.id) ?? null : null, companyLogo, companyColor, partners };
});

/** Same data without a session (sign-in page), through a function that returns names and logos only. */
export async function getPublicBranding() {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("public_branding");
    const rows = (data ?? []) as { kind: string; name: string; name_en: string | null; code: string | null; logo_path: string | null; brand_color: string | null }[];
    const company = rows.find((r) => r.kind === "company");
    return {
      companyLogo: logoUrl(company?.logo_path),
      partners: rows.filter((r) => r.kind === "partner").map((r) => ({ code: r.code, name: r.name, name_en: r.name_en, logo: logoUrl(r.logo_path), color: r.brand_color }) as Partner),
    };
  } catch {
    return { companyLogo: null, partners: [] as Partner[] };
  }
}
