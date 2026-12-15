import { requireCap } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { sp1 } from "@/lib/gl";
import { Flash, PageHeader } from "@/components/ui";
import { RequestForm } from "@/components/RequestForm";

export default async function NewRequest({ searchParams }: PageProps<"/finance/requests/new">) {
  await requireCap("pr.create");
  const sp = await searchParams;
  const { t } = await getI18n();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader module="finance" icon="send" title={t("طلب صرف جديد")} subtitle={t("يُحال تلقائياً إلى الإدارة المالية للمراجعة ثم للاعتماد")} />
      <Flash error={sp1(sp, "error") || undefined} />
      <RequestForm />
    </div>
  );
}
