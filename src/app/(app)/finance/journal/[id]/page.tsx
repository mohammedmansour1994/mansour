import Link from "next/link";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { Icon } from "@/components/Icon";
import { FxHead } from "@/components/fx/Fx";
import { EntryView } from "@/components/fx/EntryView";

export default async function JournalDetail({ params, searchParams }: PageProps<"/finance/journal/[id]">) {
  await requirePerm("finance", "view");
  const { id } = await params;
  const { t } = await getI18n();
  return (
    <div className="fx">
      <FxHead title={t("تفاصيل القيد")} actions={<><Link href={`/finance/journal?e=${id}`}><Icon name="sheet" /> {t("القائمة والتفاصيل")}</Link><Link href="/finance/journal"><Icon name="journal" /> {t("القيود اليومية")}</Link></>} />
      <EntryView id={id} sp={await searchParams} back={`/finance/journal/${id}`} />
    </div>
  );
}
