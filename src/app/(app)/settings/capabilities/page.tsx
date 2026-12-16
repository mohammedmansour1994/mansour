import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCtx, requireCap } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/labels";
import { getI18n } from "@/lib/i18n";
import { Card, Field, Flash, PageHeader, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Icon } from "@/components/Icon";

const ROLES = Object.keys(ROLE_LABELS).filter((r) => r !== "gm");

async function saveRoleCaps(fd: FormData) {
  "use server";
  await requireCap("users.manage");
  const supabase = await createClient();
  const { data: caps } = await supabase.from("capabilities").select("key");
  const want = ROLES.flatMap((role) => (caps ?? []).filter((c) => fd.get(`${role}|${c.key}`) === "on").map((c) => ({ role, cap: c.key })));
  const { error: de } = await supabase.from("role_capabilities").delete().in("role", ROLES);
  if (de) redirect(`/settings/capabilities?error=${encodeURIComponent(de.message)}`);
  if (want.length) {
    const { error } = await supabase.from("role_capabilities").insert(want);
    if (error) redirect(`/settings/capabilities?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/", "layout");
  redirect("/settings/capabilities?ok=1");
}

async function saveUserCap(fd: FormData) {
  "use server";
  await requireCap("users.manage");
  const supabase = await createClient();
  const user_id = String(fd.get("user_id") ?? "");
  const cap = String(fd.get("cap") ?? "");
  const mode = String(fd.get("mode") ?? "");
  if (!user_id || !cap) redirect("/settings/capabilities?error=" + encodeURIComponent("اختر المستخدم والصلاحية"));
  const { error } =
    mode === "default"
      ? await supabase.from("user_capabilities").delete().eq("user_id", user_id).eq("cap", cap)
      : await supabase.from("user_capabilities").upsert({ user_id, cap, granted: mode === "grant" });
  if (error) redirect(`/settings/capabilities?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/", "layout");
  redirect("/settings/capabilities?ok=1#users");
}

async function saveFinanceSettings(fd: FormData) {
  "use server";
  const ctx = await getCtx();
  if (ctx.profile.role !== "gm") redirect("/settings/capabilities");
  const supabase = await createClient();
  const v = Number(String(fd.get("gm_approval_above") ?? "").replace(/,/g, ""));
  const { error } = await supabase
    .from("finance_settings")
    .update({ gm_approval_above: Number.isFinite(v) && v > 0 ? v : 2000, require_attachment: fd.get("require_attachment") === "on" })
    .eq("id", 1);
  if (error) redirect(`/settings/capabilities?error=${encodeURIComponent(error.message)}`);
  redirect("/settings/capabilities?ok=1");
}

/** Fine-grained permissions: who may request, review, approve, pay, see reports… */
export default async function CapabilitiesPage({ searchParams }: PageProps<"/settings/capabilities">) {
  const ctx = await getCtx();
  if (!ctx.has("users.manage") && !ctx.can("admin", "view")) redirect("/");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const [{ data: caps }, { data: rc }, { data: uc }, { data: users }, { data: fs }] = await Promise.all([
    supabase.from("capabilities").select("*").order("sort"),
    supabase.from("role_capabilities").select("role, cap"),
    supabase.from("user_capabilities").select("user_id, cap, granted"),
    supabase.from("profiles").select("id, full_name, email, role").order("full_name"),
    supabase.from("finance_settings").select("*").maybeSingle(),
  ]);
  const on = new Set((rc ?? []).map((r) => `${r.role}|${r.cap}`));
  const canEdit = ctx.has("users.manage");
  const capLabel = (key: string) => {
    const c = (caps ?? []).find((x) => x.key === key);
    return c ? (lang === "en" ? c.label_en : c.label_ar) : key;
  };
  const uname = (id: string) => {
    const u = (users ?? []).find((x) => x.id === id);
    return u ? u.full_name || u.email : id;
  };

  return (
    <div>
      <PageHeader
        module="admin"
        icon="permissions"
        title={t("الصلاحيات المالية التفصيلية")}
        subtitle={t("من يطلب، ومن يراجع، ومن يعتمد، ومن يصرف، ومن يرى التقارير. المدير العام له كل الصلاحيات.")}
      />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <div className="mb-1 flex items-center gap-2 font-semibold"><Icon name="permissions" className="h-4 w-4" /> {t("فصل المهام مفروض في قاعدة البيانات")}</div>
        <ul className="list-disc space-y-0.5 ps-5">
          <li>{t("لا يستطيع أحد مراجعة أو اعتماد طلبه بنفسه.")}</li>
          <li>{t("من راجع الطلب لا يستطيع اعتماده، ومن أنشأ الطلب لا يستطيع إصدار سند صرفه.")}</li>
          <li>{t("الطلبات التي تبلغ حد الاعتماد الثاني تحتاج اعتماد المدير العام أيضاً.")}</li>
          <li>{t("السندات والقيود المرحّلة لا تُحذف ولا تُعدّل، وتُلغى فقط بقيد عكسي مع ذكر السبب، وكل ذلك في سجل التدقيق.")}</li>
        </ul>
      </div>

      <form action={saveRoleCaps}>
        <Card title={t("صلاحيات كل دور")} pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-start font-semibold">{t("الصلاحية")}</th>
                  <th className="px-3 py-3 text-center font-semibold">{t(ROLE_LABELS.gm)}</th>
                  {ROLES.map((r) => <th key={r} className="px-3 py-3 text-center font-semibold">{t(ROLE_LABELS[r])}</th>)}
                </tr>
              </thead>
              <tbody>
                {(caps ?? []).map((c) => (
                  <tr key={c.key} className="border-t border-slate-100">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-800">{lang === "en" ? c.label_en : c.label_ar}</div>
                      <div className="text-xs text-slate-400" dir="ltr">{c.key}</div>
                    </td>
                    <td className="text-center"><input type="checkbox" checked disabled className="h-4 w-4 accent-indigo-700" readOnly /></td>
                    {ROLES.map((r) => (
                      <td key={r} className="text-center">
                        <input type="checkbox" name={`${r}|${c.key}`} defaultChecked={on.has(`${r}|${c.key}`)} disabled={!canEdit} className="h-4 w-4 accent-indigo-700" />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canEdit && <div className="flex justify-end p-4"><SubmitButton>{t("حفظ صلاحيات الأدوار")}</SubmitButton></div>}
        </Card>
      </form>

      <div id="users" className="grid gap-6 lg:grid-cols-2">
        <Card title={t("استثناءات لمستخدم معيّن")} subtitle={t("تمنح أو تسحب صلاحية من شخص بعينه بغض النظر عن دوره")}>
          {canEdit ? (
            <form action={saveUserCap} className="grid grid-cols-1 gap-3">
              <Field label={t("المستخدم")}>
                <select name="user_id" required className={inputCls}>
                  <option value="">{t("اختر…")}</option>
                  {(users ?? []).filter((u) => u.role !== "gm").map((u) => (
                    <option key={u.id} value={u.id}>{u.full_name || u.email} · {t(ROLE_LABELS[u.role] ?? u.role)}</option>
                  ))}
                </select>
              </Field>
              <Field label={t("الصلاحية")}>
                <select name="cap" required className={inputCls}>
                  {(caps ?? []).map((c) => <option key={c.key} value={c.key}>{lang === "en" ? c.label_en : c.label_ar}</option>)}
                </select>
              </Field>
              <Field label={t("الإجراء")}>
                <select name="mode" className={inputCls}>
                  <option value="grant">{t("منح")}</option>
                  <option value="revoke">{t("سحب")}</option>
                  <option value="default">{t("إرجاع لصلاحية الدور")}</option>
                </select>
              </Field>
              <div><SubmitButton>{t("حفظ")}</SubmitButton></div>
            </form>
          ) : (
            <p className="text-sm text-slate-500">{t("لا تملك صلاحية إدارة المستخدمين.")}</p>
          )}
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {(uc ?? []).map((x) => (
              <li key={`${x.user_id}${x.cap}`} className="flex items-center justify-between gap-3 py-2">
                <span>{uname(x.user_id)} · <span className="text-slate-500">{capLabel(x.cap)}</span></span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${x.granted ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                  {x.granted ? t("ممنوحة") : t("مسحوبة")}
                </span>
              </li>
            ))}
            {!uc?.length && <li className="py-2 text-slate-400">{t("لا توجد استثناءات.")}</li>}
          </ul>
        </Card>

        <Card title={t("ضوابط الاعتماد")} subtitle={t("يعدّلها المدير العام فقط")}>
          <form action={saveFinanceSettings} className="grid grid-cols-1 gap-4">
            <Field label={t("حد الاعتماد الثاني من المدير العام (د.ك)")}>
              <input name="gm_approval_above" defaultValue={fs?.gm_approval_above ?? 2000} inputMode="decimal" disabled={ctx.profile.role !== "gm"} className={`${inputCls} num`} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="require_attachment" defaultChecked={fs?.require_attachment ?? true} disabled={ctx.profile.role !== "gm"} className="h-4 w-4 accent-indigo-700" />
              {t("المستندات المؤيدة إلزامية لإرسال أي طلب صرف")}
            </label>
            {ctx.profile.role === "gm" && <div><SubmitButton>{t("حفظ الضوابط")}</SubmitButton></div>}
          </form>
        </Card>
      </div>
    </div>
  );
}
