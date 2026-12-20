"use server";

import { siteUrl } from "@/lib/site-url";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient, createClient, hasAdminKey } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";

export async function inviteUser(fd: FormData) {
  const ctx = await requirePerm("admin", "create");
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const full_name = String(fd.get("full_name") ?? "").trim();
  const role = String(fd.get("role") ?? "hr");
  const companies = fd.getAll("companies").map(String);
  const employee_id = String(fd.get("employee_id") ?? "");
  if (!email) redirect("/users?error=" + encodeURIComponent("البريد مطلوب"));
  if (role === "gm" && ctx.profile.role !== "gm") redirect("/users?error=" + encodeURIComponent("فقط المدير العام يمنح هذا الدور"));

  if (!hasAdminKey())
    redirect(
      "/users?error=" +
        encodeURIComponent("دعوة المستخدمين تحتاج إضافة المفتاح السري SUPABASE_SERVICE_ROLE_KEY في إعدادات Vercel. باقي النظام يعمل بدونه."),
    );
  // The admin client is used only to send the invitation email.
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name },
    redirectTo: `${await siteUrl()}/auth/set-password`,
  });
  if (error || !data.user) redirect("/users?error=" + encodeURIComponent(error?.message ?? "تعذّر إرسال الدعوة"));

  // Role, companies and employee link are set as the signed-in admin (RLS + gm guard apply).
  const supabase = await createClient();
  const uid = data.user.id;
  const { error: e1 } = await supabase.from("profiles").update({ full_name, role, is_active: true }).eq("id", uid);
  if (e1) redirect("/users?error=" + encodeURIComponent(e1.message));
  if (companies.length) await supabase.from("user_companies").insert(companies.map((company_id) => ({ user_id: uid, company_id })));
  if (employee_id) await supabase.from("employees").update({ user_id: uid }).eq("id", employee_id);
  revalidatePath("/users");
  redirect("/users?ok=" + encodeURIComponent(`تم إرسال الدعوة إلى ${email}`));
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
