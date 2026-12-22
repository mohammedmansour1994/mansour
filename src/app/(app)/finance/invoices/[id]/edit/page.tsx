import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { PageHeader } from "@/components/ui";
import { InvoiceEditor } from "@/components/InvoiceEditor";

export default async function EditInvoicePage({ params }: PageProps<"/finance/invoices/[id]/edit">) {
  await requirePerm("finance", "edit");
  const { id } = await params;
  const t = await getT();
  const supabase = await createClient();
  const { data: v } = await supabase.from("invoices").select("*").eq("id", id).maybeSingle();
  if (!v || v.status !== "active") redirect(`/finance/invoices/${id}`);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader module="finance" icon="receipt" title={`${t("تعديل الفاتورة")} ${v.serial}`} subtitle={t("القيد يتعدل لوحده، والقيم القديمة تفضل محفوظة في سجل التعديلات")} />
      <InvoiceEditor invoice={v} />
    </div>
  );
}
