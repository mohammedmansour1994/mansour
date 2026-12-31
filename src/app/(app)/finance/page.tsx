import { requirePerm } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { sp1 } from "@/lib/gl";
import { Flash } from "@/components/ui";
import { HomeTabs } from "@/components/fx/Client";
import { NeedsYou } from "@/components/fx/Fx";
import { financeTabs } from "@/components/fx/financeTabs";

/** The finance groups on their own. The home page shows the same groups beside the other departments. */
export default async function FinanceHome({ searchParams }: PageProps<"/finance">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const t = await getT();
  const { tabs, need } = await financeTabs(ctx);
  return (
    <div className="fx">
      <h1 className="sr-only">{t("المالية")}</h1>
      <HomeTabs tabs={tabs} name="fx-home" more={t("كل المجموعات")} />
      <div className="mt-4 empty:hidden"><Flash ok={sp.ok ? t("تم الحفظ") : undefined} error={sp1(sp, "error") || undefined} /></div>
      <NeedsYou label={t("تحتاج نظرك")} items={need} />
    </div>
  );
}
