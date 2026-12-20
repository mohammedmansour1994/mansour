import Link from "next/link";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { AGENTS } from "@/lib/ai/agents";
import { canUseAgent, hasAiKey } from "@/lib/ai/run";
import { PageHeader, btnSecondaryCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { MeetingRoom } from "./MeetingRoom";

export const maxDuration = 300;

export default async function MeetingPage() {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  const mine = AGENTS.filter((a) => canUseAgent(ctx, a.id));
  return (
    <div>
      <PageHeader
        module="home"
        icon="groups"
        title={t("غرفة الاجتماعات")}
        subtitle={t("اجمع الموظفين الأذكياء على موضوع واحد: كل واحد يراجع بيانات قسمه ويدلي برأيه، ثم يُكتب المحضر بالقرارات والمهام")}
        actions={
          <Link href="/ai" className={btnSecondaryCls}>
            <Icon name="ai" className="h-4 w-4" /> {t("الموظفون الأذكياء")}
          </Link>
        }
      />
      {!hasAiKey() && (
        <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          {t("الموظفون الأذكياء جاهزون، ويحتاجون مفتاح Claude لبدء العمل: أضف ANTHROPIC_API_KEY في إعدادات Vercel ثم أعد النشر.")}
        </p>
      )}
      <MeetingRoom agents={mine} lang={lang} ready={hasAiKey()} chair={ctx.profile.full_name ?? ""} />
    </div>
  );
}
