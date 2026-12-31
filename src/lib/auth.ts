import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { safePath } from "@/lib/safe-path";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SIGNING_KEYS } from "@/lib/supabase/jwks";
import { COMPANY_COOKIE } from "@/lib/supabase/company-scope";

export type Module = "hr" | "operations" | "fleet" | "finance" | "documents" | "admin";
export type Action = "view" | "create" | "edit" | "delete";
export type Role =
  | "gm"
  | "finance"
  | "ops_manager"
  | "supervisor"
  | "hr"
  | "fleet"
  | "sys_admin";

export const MODULES: Module[] = ["hr", "operations", "fleet", "finance", "documents", "admin"];
export const ACTIONS: Action[] = ["view", "create", "edit", "delete"];

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: Role;
  is_active: boolean;
};

export type Company = { id: string; name: string; name_en: string | null; is_parent: boolean };

export type Cap =
  | "pr.create" | "pr.view_all" | "pr.review" | "pr.approve"
  | "voucher.issue" | "voucher.cancel" | "je.create" | "je.approve"
  | "ledger.view" | "reports.view" | "reports.board" | "coa.manage" | "period.close" | "users.manage";

export type Ctx = {
  profile: Profile;
  /** The company the person is working in, as a list of one (empty when they have none). */
  companies: Company[];
  company: Company | null;
  /** Every company the person may open. */
  allCompanies: Company[];
  can: (module: Module, action: Action) => boolean;
  /** Fine-grained capability (role default + per-user override). The database enforces the same rules. */
  has: (cap: Cap) => boolean;
};

/**
 * The signed-in user's profile, companies and permission check, before a company is chosen.
 * The UI uses `can` to hide buttons; the database (RLS) enforces the same rules.
 */
export const getUserCtx = cache(async (): Promise<Ctx> => {
  const supabase = await createClient({ allCompanies: true });
  const { data: claims } = await supabase.auth.getClaims(undefined, { jwks: SIGNING_KEYS });
  const uid = claims?.claims?.sub;
  if (!uid) redirect("/login");

  // One round of parallel queries. The permission tables are small and readable by
  // every signed-in user, so they are filtered here instead of waiting for the role first.
  const [{ data: profile }, { data: allPerms }, { data: companies }, { data: allRoleCaps }, { data: userCaps }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, is_active").eq("id", uid).single(),
    supabase.from("role_permissions").select("*"),
    supabase.from("companies").select("id, name, name_en, is_parent").order("is_parent", { ascending: false }).order("name"),
    supabase.from("role_capabilities").select("role, cap"),
    supabase.from("user_capabilities").select("cap, granted").eq("user_id", uid),
  ]);
  if (!profile || !profile.is_active) redirect("/login?disabled=1");
  const perms = (allPerms ?? []).filter((p) => p.role === profile.role);
  const roleCaps = (allRoleCaps ?? []).filter((r) => r.role === profile.role);

  const map = new Map<string, boolean>();
  for (const p of perms ?? []) {
    map.set(`${p.module}:view`, p.can_view);
    map.set(`${p.module}:create`, p.can_create);
    map.set(`${p.module}:edit`, p.can_edit);
    map.set(`${p.module}:delete`, p.can_delete);
  }
  const can = (module: Module, action: Action) =>
    profile.role === "gm" || map.get(`${module}:${action}`) === true;

  const caps = new Set((roleCaps ?? []).map((r) => r.cap as string));
  for (const u of userCaps ?? []) {
    if (u.granted) caps.add(u.cap);
    else caps.delete(u.cap);
  }
  const has = (cap: Cap) => profile.role === "gm" || caps.has(cap);

  const all = (companies ?? []) as Company[];
  const chosen = (await cookies()).get(COMPANY_COOKIE)?.value;
  const company = all.find((c) => c.id === chosen) ?? (all.length === 1 ? all[0] : null);
  return { profile: profile as Profile, companies: company ? [company] : [], company, allCompanies: all, can, has };
});

/** The same, inside the chosen company. Without a choice the person is sent to choose one. */
export const getCtx = cache(async (): Promise<Ctx> => {
  const ctx = await getUserCtx();
  if (!ctx.company && ctx.allCompanies.length) {
    const here = safePath((await headers()).get("x-here"));
    redirect(here === "/" ? "/select-company" : `/select-company?back=${encodeURIComponent(here)}`);
  }
  return ctx;
});

/** Use at the top of a page or server action. */
export async function requirePerm(module: Module, action: Action = "view") {
  const ctx = await getCtx();
  if (!ctx.can(module, action)) redirect("/?denied=1");
  return ctx;
}

/** Use at the top of a page or server action that needs a capability. */
export async function requireCap(cap: Cap) {
  const ctx = await getCtx();
  if (!ctx.has(cap)) redirect("/?denied=1");
  return ctx;
}
