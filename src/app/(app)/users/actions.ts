"use server";

import { FunctionsHttpError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getT } from "@/lib/i18n";

const ADD_USER_ERRORS: Record<string, string> = {
  not_allowed: "لا تملك صلاحية إدارة المستخدمين.",
  gm_only: "فقط المدير العام يمنح هذا الدور",
  name_required: "الاسم مطلوب",
  bad_email: "البريد الإلكتروني غير صحيح",
  weak_password: "كلمة المرور ضعيفة. اكتب 8 أحرف على الأقل فيها حروف وأرقام",
  email_exists: "هذا البريد له حساب بالفعل",
  setup_failed_account_left: "أُنشئ الحساب لكن لم يكتمل ضبط صلاحياته. عدّل دوره وشركاته من القائمة بالأسفل",
};

export type AddUserResult = { error: string } | { error: null; linked: boolean };

/** Adds a user who can sign in right away. The account is made by the create-user function on Supabase. */
export async function addUser(fd: FormData): Promise<AddUserResult> {
  await requirePerm("admin", "create");
  const t = await getT();
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke<{ linked: boolean }>("create-user", {
    body: {
      email: String(fd.get("email") ?? "").trim().toLowerCase(),
      password: String(fd.get("password") ?? ""),
      full_name: String(fd.get("full_name") ?? "").trim(),
      role: String(fd.get("role") ?? ""),
      companies: fd.getAll("companies").map(String),
      employee_id: String(fd.get("employee_id") ?? ""),
    },
  });
  if (error || !data) {
    const body = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    if (body?.error === "setup_failed_account_left") revalidatePath("/users");
    return { error: t(ADD_USER_ERRORS[body?.error] ?? "تعذّرت إضافة المستخدم. حاول مرة أخرى") };
  }
  revalidatePath("/users");
  return { error: null, linked: data.linked };
}

export async function updateUser(fd: FormData) {
  const ctx = await requirePerm("admin", "edit");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const role = String(fd.get("role"));
  const is_active = fd.get("is_active") === "on";
  const companies = fd.getAll("companies").map(String);
  if (id === ctx.profile.id && !is_active) redirect("/users?error=" + encodeURIComponent("لا يمكنك تعطيل حسابك"));
  const patch: Record<string, unknown> = { role, is_active, full_name: String(fd.get("full_name") ?? "") || null };
  if (fd.has("username")) patch.username = String(fd.get("username") ?? "").trim() || null;
  const { error } = await supabase.from("profiles").update(patch).eq("id", id);
  if (error)
    redirect(
      "/users?error=" +
        encodeURIComponent(error.code === "23505" ? "اسم المستخدم مستخدم لحساب آخر" : error.code === "23514" ? "اسم المستخدم: 3 إلى 32 حرفاً إنجليزياً أو رقماً أو . _ -" : error.message),
    );
  await supabase.from("user_companies").delete().eq("user_id", id);
  if (companies.length) await supabase.from("user_companies").insert(companies.map((company_id) => ({ user_id: id, company_id })));
  revalidatePath("/users");
  redirect("/users?ok=" + encodeURIComponent("تم الحفظ"));
}
