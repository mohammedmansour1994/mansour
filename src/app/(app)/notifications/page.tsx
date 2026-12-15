import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { Card, PageHeader, btnSecondaryCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { markNotifications } from "@/app/(app)/finance/spend-actions";
import { upcomingExpiries } from "@/lib/expiries";

export default async function NotificationsPage() {
  const ctx = await getCtx();
  const { t, locale } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", ctx.profile.id)
    .order("created_at", { ascending: false })
    .limit(200);
  const list = data ?? [];
  const expiring = ctx.can("documents", "view") ? (await upcomingExpiries(ctx, 30)).length : 0;
  // titles are stored in Arabic with a document number at the end: translate the words, keep the number
  const tr = (s: string | null) => {
    if (!s) return "";
    const m = s.match(/^(.*?)\s+((?:PR|PV|RV)-\S+)$/);
    return m ? `${t(m[1])} ${m[2]}` : t(s);
  };
  const unread = list.filter((n) => !n.read_at).length;
  const when = (s: string) =>
    new Date(s).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        module="home"
        icon="bell"
        title={t("الإشعارات")}
        subtitle={unread ? `${unread} ${t("إشعار غير مقروء")}` : t("لا توجد إشعارات جديدة")}
        actions={
          unread > 0 && (
            <form action={markNotifications}>
              <button className={btnSecondaryCls}>
                <Icon name="ok" className="h-4 w-4" /> {t("تعليم الكل كمقروء")}
              </button>
            </form>
          )
        }
      />
      {expiring > 0 && (
        <Link href="/documents?expiring=1" className="card mb-4 flex items-center gap-3 border-amber-200 p-4 hover:shadow-lg">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-700"><Icon name="clock" className="h-[18px] w-[18px]" /></span>
          <span className="flex-1 text-sm font-medium text-slate-800">{expiring} {t("مستند ينتهي خلال 30 يوماً أو انتهى")}</span>
          <Icon name="left" className="h-4 w-4 text-slate-400 ltr:rotate-180" />
        </Link>
      )}
      <Card>
        {list.length ? (
          <ul className="divide-y divide-slate-100">
            {list.map((n) => (
              <li key={n.id} className={`flex items-start gap-3 py-3 ${n.read_at ? "opacity-70" : ""}`}>
                <span className={`mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${n.read_at ? "bg-slate-100 text-slate-500" : "bg-brand-50 text-brand"}`}>
                  <Icon name={/رفض/.test(n.title) ? "bad" : /إعادة|أعيد/.test(n.title) ? "undo" : /اعتماد|اعتُمد|سند/.test(n.title) ? "ok" : "bell"} className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {!n.read_at && <span className="h-2 w-2 rounded-full bg-coral" />}
                    <span className="font-semibold text-slate-800">{tr(n.title)}</span>
                  </div>
                  {n.body && <p className="mt-0.5 text-sm text-slate-600">{tr(n.body)}</p>}
                  <div className="mt-1 text-xs text-slate-400">{when(n.created_at)}</div>
                </div>
                {n.link && (
                  <form action={markNotifications}>
                    <input type="hidden" name="id" value={n.id} />
                    <input type="hidden" name="go" value={n.link} />
                    <button className="rounded-lg px-3 py-1.5 text-sm font-semibold text-brand hover:bg-brand-50">{t("فتح")}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-sm text-slate-500">{t("لا توجد إشعارات بعد.")}</p>
        )}
      </Card>
      <p className="mt-3 text-center text-xs text-slate-400">
        <Link href="/finance/requests" className="hover:underline">{t("طلبات الصرف")}</Link>
      </p>
    </div>
  );
}
