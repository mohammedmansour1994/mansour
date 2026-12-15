import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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

export type Ctx = {
  profile: Profile;
  companies: Company[];
  can: (module: Module, action: Action) => boolean;
};

/**
 * The signed-in user's profile, visible companies and permission check.
 * The UI uses `can` to hide buttons; the database (RLS) enforces the same rules.
 */
export const getCtx = cache(async (): Promise<Ctx> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, is_active")
    .eq("id", user.id)
    .single();
  if (!profile || !profile.is_active) redirect("/login?disabled=1");

  const [{ data: perms }, { data: companies }] = await Promise.all([
    supabase.from("role_permissions").select("*").eq("role", profile.role),
    supabase.from("companies").select("id, name, name_en, is_parent").order("is_parent", { ascending: false }).order("name"),
  ]);

  const map = new Map<string, boolean>();
  for (const p of perms ?? []) {
    map.set(`${p.module}:view`, p.can_view);
    map.set(`${p.module}:create`, p.can_create);
    map.set(`${p.module}:edit`, p.can_edit);
    map.set(`${p.module}:delete`, p.can_delete);
  }
  const can = (module: Module, action: Action) =>
    profile.role === "gm" || map.get(`${module}:${action}`) === true;

  return { profile: profile as Profile, companies: (companies ?? []) as Company[], can };
});

/** Use at the top of a page or server action. */
export async function requirePerm(module: Module, action: Action = "view") {
  const ctx = await getCtx();
  if (!ctx.can(module, action)) redirect("/?denied=1");
  return ctx;
}
