import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { createAdminClient, createClient, hasAdminKey } from "@/lib/supabase/server";
import { alertRecipients, collectAlerts } from "@/lib/alerts";
import { Card, Flash, PageHeader, btnCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";
import { addAlertEmail, removeAlertEmail, sendTestAlert } from "./actions";

export default async function AlertSettingsPage({ searchParams }: PageProps<"/settings/alerts">) {
  const ctx = await requirePerm("admin", "view");
  const sp = await searchParams;
  const { t, date } = await getI18n();
  const supabase = await createClient();
  const { data: extra, error } = await supabase.from("alert_emails").select("id, email").order("email");
  const admin = hasAdminKey() && ctx.company ? createAdminClient(ctx.company.id) : null;
  const [recip, items] = admin ? await Promise.all([alertRecipients(admin, ctx.company!.id), collectAlerts(admin, true)]) : [null, []];
  const hasResend = !!process.env.RESEND_API_KEY?.trim();
  const hasCron = !!process.env.CRON_SECRET?.trim();
  const canEdit = ctx.can("admin", "edit");
  const step = (ok: boolean, text: string) => (
    <li className="flex items-center gap-2">
      <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${ok ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-700"}`}>{ok ? "✓" : "!"}</span>
      <span className={ok ? "text-slate-700" : "font-semibold text-amber-800"}>{text}</span>
    </li>
  );

  return (
    <div>
      <PageHeader module="admin" icon="bell" title={t("تنبيهات الانتهاء بالإيميل")} subtitle={t("رسالة يومية الساعة 8 صباحاً قبل انتهاء الإقامة والليسن وأوراق السائقين والسيارات والشركة")} />
      <Flash
        ok={sp.ok === "sent" ? `${t("تم إرسال رسالة تجربة إلى بريدك")} (${sp.n})` : sp.ok === "empty" ? t("لا توجد مستندات تنتهي خلال 30 يوماً، فلم تُرسل رسالة.") : sp.ok ? t("تم الحفظ.") : undefined}
        error={typeof sp.error === "string" ? t(sp.error) : undefined}
      />
      {error && <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">{t("هذه الصفحة تحتاج تحديث قاعدة البيانات 0008 أولاً.")}</p>}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title={t("حالة التشغيل")}>
          <ul className="space-y-2.5 text-sm">
            {step(hasResend, hasResend ? t("خدمة الإيميل (Resend) مربوطة") : t("أضف RESEND_API_KEY في Vercel"))}
            {step(hasCron, hasCron ? t("الإرسال اليومي التلقائي مفعّل") : t("أضف CRON_SECRET في Vercel"))}
            {step(!!admin, admin ? t("مفتاح الخادم موجود") : t("أضف SUPABASE_SERVICE_ROLE_KEY في Vercel"))}
          </ul>
          <p className="mt-4 text-xs leading-6 text-slate-500">
            {t("يصل التنبيه قبل الانتهاء بـ 30 و14 و7 و3 أيام ويوم واحد، وفي يوم الانتهاء، ثم مرة كل أسبوع بعد الانتهاء حتى يُجدَّد. ويظهر أيضاً في الإشعارات داخل النظام.")}
          </p>
          {canEdit && (
            <form action={sendTestAlert} className="mt-4">
              <SubmitButton className={btnCls}>{t("أرسل رسالة تجربة إلى بريدي الآن")}</SubmitButton>
            </form>
          )}
        </Card>

        <Card title={t("من يستلم التنبيهات")} subtitle={t("المدير العام والموارد البشرية ومدير النظام تلقائياً، وأي بريد تضيفه هنا")}>
          {recip && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {recip.emails.map((e) => <span key={e} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700" dir="ltr">{e}</span>)}
            </div>
          )}
          <ul className="mb-3 space-y-1.5">
            {(extra ?? []).map((e) => (
              <li key={e.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <span dir="ltr">{e.email}</span>
                {canEdit && (
                  <form action={removeAlertEmail}>
                    <input type="hidden" name="id" value={e.id} />
                    <button className="text-xs font-semibold text-rose-600">{t("إزالة")}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {canEdit && !error && (
            <form action={addAlertEmail} className="flex gap-2">
              <input name="email" type="email" required placeholder="name@example.com" dir="ltr" className={inputCls} />
              <SubmitButton className={btnSecondaryCls}>{t("إضافة")}</SubmitButton>
            </form>
          )}
        </Card>
      </div>

      <Card title={t("ما ينتهي خلال 30 يوماً الآن")} subtitle={`${items.length}`} pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <tbody>
              {items.length === 0 && <tr><td className="px-5 py-8 text-center text-slate-400">{t("لا شيء ينتهي قريباً.")}</td></tr>}
              {items.slice(0, 300).map((i, n) => (
                <tr key={n} className="border-t border-slate-100">
                  <td className="px-5 py-2.5 font-semibold text-slate-800">{i.who}</td>
                  <td className="px-5 py-2.5 text-slate-600">{t(i.what)}</td>
                  <td className="px-5 py-2.5 text-slate-600">{date(i.date)}</td>
                  <td className={`px-5 py-2.5 font-bold ${i.days < 0 ? "text-coral" : i.days <= 7 ? "text-amber-600" : "text-indigo-700"}`}>
                    {i.days < 0 ? `${t("منتهي منذ")} ${-i.days} ${t("يوم")}` : i.days === 0 ? t("ينتهي اليوم") : `${t("بعد")} ${i.days} ${t("يوم")}`}
                  </td>
                  <td className="px-5 py-2.5"><a href={i.link} className="inline-flex items-center gap-1 text-brand"><Icon name="left" className="h-4 w-4" /></a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
