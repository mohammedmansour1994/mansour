import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/server";
import { AGENTS, agentById, type AgentId } from "@/lib/ai/agents";
import { canAct, canUseAgent, hasAiKey } from "@/lib/ai/run";
import { AGENT_AUDIENCE, agentAddress } from "@/lib/ai/actions";
import Link from "next/link";
import { Card, Flash, PageHeader, btnSecondaryCls } from "@/components/ui";
import { Icon, Icon3D } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";
import { AiWorkspace } from "./AiWorkspace";
import { runReviewNow } from "./actions";

export const maxDuration = 300;

export default async function AiPage({ searchParams }: PageProps<"/ai">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang, locale } = await getI18n();
  const mine = AGENTS.filter((a) => canUseAgent(ctx, a.id));
  const boss = ctx.profile.role === "gm" || ctx.profile.role === "sys_admin";
  const want = typeof sp.agent === "string" ? agentById(sp.agent) : undefined;
  const start = want && mine.some((a) => a.id === want.id) ? want.id : mine[0]?.id;

  // what the AI employees did lately, for the people who manage each area
  let log: { id: number; agent: AgentId; kind: string; summary: string; details: { report?: string } | null; created_at: string }[] = [];
  let logReady = true;
  if (hasAdminKey() && mine.length) {
    const visible = mine.filter((a) => boss || AGENT_AUDIENCE[a.id].includes(ctx.profile.role)).map((a) => a.id);
    if (visible.length) {
      const { data, error } = await createAdminClient().from("ai_activity").select("id, agent, kind, summary, details, created_at").in("agent", visible).eq("details->>company_id", ctx.company?.id ?? "").order("created_at", { ascending: false }).limit(30);
      if (error) logReady = false;
      log = (data ?? []) as typeof log;
    }
  }
  const when = (s: string) => new Date(s).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const KIND: Record<string, string> = { daily_review: t("المراجعة الصباحية"), notification: t("إشعار"), email: t("إيميل"), meeting: t("اجتماع") };

  return (
    <div>
      <PageHeader
        module="home"
        icon="ai"
        title={t("الموظفون الأذكياء")}
        subtitle={t("فريق ذكاء اصطناعي يعمل داخل النظام: يتابع كل قسم يومياً، يرد على أسئلتك من بيانات الشركة الحية، ويرسل التنبيهات والإيميلات")}
        actions={
          <>
            <Link href="/ai/meeting" className={btnSecondaryCls}>
              <Icon name="groups" className="h-4 w-4" /> {t("غرفة الاجتماعات")}
            </Link>
            {boss && (
              <form action={runReviewNow}>
                <SubmitButton className={btnSecondaryCls}>
                  <Icon name="sparkle" className="h-4 w-4" /> {t("شغّل المراجعة الصباحية الآن")}
                </SubmitButton>
              </form>
            )}
          </>
        }
      />
      <Flash ok={sp.ok === "review" ? t("تمت المراجعة وأُرسلت التقارير في الإشعارات وبالإيميل.") : undefined} error={typeof sp.error === "string" ? t(sp.error) : undefined} />
      {!hasAiKey() && (
        <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          {t("الموظفون الأذكياء جاهزون، ويحتاجون مفتاح Claude لبدء العمل: أضف ANTHROPIC_API_KEY في إعدادات Vercel ثم أعد النشر.")}
        </p>
      )}

      {mine.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-sm text-slate-500">{t("لا يوجد موظف ذكي ضمن صلاحياتك.")}</p>
        </Card>
      ) : (
        <AiWorkspace
          agents={mine.map((a) => ({ ...a, canAct: canAct(ctx, a.id), email: agentAddress(a.id), ext: String(101 + AGENTS.indexOf(a)) }))}
          start={start!}
          lang={lang}
          ready={hasAiKey()}
          userName={ctx.profile.full_name ?? ""}
        />
      )}

      <Card title={t("سجل عمل الموظفين الأذكياء")} subtitle={t("كل صباح الساعة 8:30 يراجع كل موظف ذكي قسمه ويرسل تقريره للمسؤولين داخل النظام وبالإيميل")}>
        {!logReady ? (
          <p className="text-sm text-slate-500">{t("سجل العمل يحتاج تحديث قاعدة البيانات 0010.")}</p>
        ) : log.length ? (
          <ul className="divide-y divide-slate-100">
            {log.map((l) => {
              const a = agentById(l.agent)!;
              return (
                <li key={l.id} className="flex items-start gap-3 py-3">
                  <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-bold text-slate-800">{lang === "en" ? a.nameEn : a.name}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{KIND[l.kind] ?? l.kind}</span>
                      <span className="text-xs text-slate-400">{when(l.created_at)}</span>
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-700">{l.summary}</div>
                    {l.details?.report && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs font-semibold text-brand">{t("عرض التقرير")}</summary>
                        <p className="mt-1 whitespace-pre-line text-sm leading-7 text-slate-600">{l.details.report}</p>
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-slate-500">{t("لا يوجد نشاط بعد. أول مراجعة صباحية ستظهر هنا.")}</p>
        )}
      </Card>
    </div>
  );
}
