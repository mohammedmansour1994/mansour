import { getT } from "@/lib/i18n";
import { sp1 } from "@/lib/gl";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "@/components/InvoiceEditor";

export default async function NewInvoicePage({ searchParams }: PageProps<"/finance/invoices/new">) {
  const sp = await searchParams;
  const t = await getT();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader module="finance" icon="receipt" title={t("إضافة فاتورة")} subtitle={t("احفظ الفاتورة بصورتها ومبلغها تحت شهرها، وارجع لها في أي وقت")} />
      <InvoiceEditor start={{ dir: sp1(sp, "dir"), year: sp1(sp, "year"), month: sp1(sp, "month"), party: sp1(sp, "party") }} />
    </div>
  );
}
