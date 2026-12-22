import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/labels";
import { Badge, Card, Flash, PageHeader, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { updateUser } from "./actions";
import { AddUserForm } from "./AddUserForm";
import { getT } from "@/lib/i18n";

export default async function UsersPage({ searchParams }: PageProps<"/users">) {
  const t = await getT();
  const ctx = await requirePerm("admin", "view");
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: users }, { data: links }, { data: staff }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at"),
    supabase.from("user_companies").select("user_id, company_id"),
    supabase.from("employees").select("id, full_name_ar, job_type").is("user_id", null).neq("job_type", "driver").order("full_name_ar"),
  ]);
  const userCompanies = new Map<string, Set<string>>();
  for (const l of links ?? []) {
    if (!userCompanies.has(l.user_id)) userCompanies.set(l.user_id, new Set());
    userCompanies.get(l.user_id)!.add(l.company_id);
  }
  const roles = Object.entries(ROLE_LABELS).filter(([r]) => r !== "gm" || ctx.profile.role === "gm");
  const canEdit = ctx.can("admin", "edit");

  return (
    <div>
      <PageHeader module="admin" icon="users" title={t("المستخدمون")} subtitle={t("كل مستخدم يدخل ببريده، ويرى فقط ما يسمح به دوره وشركاته")} />
      <Flash ok={typeof sp.ok === "string" ? sp.ok : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      {ctx.can("admin", "create") && (
        <Card title={t("إضافة مستخدم جديد")}>
          <AddUserForm
            roles={roles.map(([value, label]) => ({ value, label: t(label) }))}
            staff={(staff ?? []).map((s) => ({ value: s.id, label: s.full_name_ar }))}
            companies={ctx.allCompanies.map((c) => ({ value: c.id, label: c.name }))}
            currentCompany={ctx.company?.id}
            labels={{
              name: t("الاسم *"),
              email: t("البريد الإلكتروني *"),
              password: t("كلمة المرور * (8 أحرف على الأقل)"),
              role: t("الدور"),
              employee: t("ربطه بملف موظف (ضروري للمشرف)"),
              companies: t("الشركات المسموحة"),
              submit: t("إضافة المستخدم"),
              added: t("تمت الإضافة، ويمكنه الدخول الآن. أرسل له هذه البيانات:"),
              notLinked: t("لم يتم ربطه بملف الموظف."),
              msgTitle: t("بيانات الدخول إلى نظام سمو"),
              msgLink: t("الرابط"),
              msgEmail: t("البريد الإلكتروني"),
              msgPassword: t("كلمة المرور"),
              msgChange: t("لتغيير كلمة المرور بعد الدخول: اضغط على صورة حسابك ثم «تغيير كلمة المرور»."),
              email_send: t("إرسال بالإيميل"),
              whatsapp: t("إرسال بالواتساب"),
              copy: t("نسخ البيانات"),
              copied: t("تم النسخ"),
              another: t("إضافة مستخدم آخر"),
            }}
          />
        </Card>
      )}

      <div className="space-y-3">
        {(users ?? []).map((u) => (
          <form key={u.id} action={updateUser} className="grid grid-cols-1 items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-6">
            <input type="hidden" name="id" value={u.id} />
            <label className="block text-sm md:col-span-2">
              <span className="mb-1 block text-slate-500" dir="ltr">{u.email}</span>
              <input name="full_name" defaultValue={u.full_name ?? ""} disabled={!canEdit} className={inputCls} />
              {"username" in u && (
                <input
                  name="username"
                  defaultValue={u.username ?? ""}
                  disabled={!canEdit}
                  dir="ltr"
                  pattern="[A-Za-z0-9._\-]{3,32}"
                  placeholder={t("اسم المستخدم للدخول (اختياري)")}
                  title={t("3 إلى 32 حرفاً إنجليزياً أو رقماً أو . _ -")}
                  className={`${inputCls} mt-2`}
                />
              )}
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-slate-600">{t("الدور")}</span>
              <select name="role" defaultValue={u.role} disabled={!canEdit || (u.role === "gm" && ctx.profile.role !== "gm")} className={inputCls}>
                {(u.role === "gm" && ctx.profile.role !== "gm" ? Object.entries(ROLE_LABELS) : roles).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <div className="text-sm md:col-span-2">
              <span className="mb-1 block text-slate-600">{t("الشركات")}</span>
              {u.role === "gm" ? (
                <Badge tone="indigo">{t("كل الشركات")}</Badge>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {ctx.allCompanies.map((c) => (
                    <label key={c.id} className="flex items-center gap-1"><input type="checkbox" name="companies" value={c.id} disabled={!canEdit} defaultChecked={userCompanies.get(u.id)?.has(c.id)} />{c.name}</label>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="is_active" defaultChecked={u.is_active} disabled={!canEdit} />{t("نشط")}</label>
              {canEdit && !(u.role === "gm" && ctx.profile.role !== "gm") && <SubmitButton className="rounded-lg border border-indigo-700 px-3 py-1.5 text-sm text-indigo-700 hover:bg-indigo-50">{t("حفظ")}</SubmitButton>}
            </div>
          </form>
        ))}
      </div>
    </div>
  );
}
