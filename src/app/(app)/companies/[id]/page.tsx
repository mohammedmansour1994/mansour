import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { Card, Flash, PageHeader } from "@/components/ui";
import { CompanyFields } from "@/components/CompanyFields";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { SubmitButton } from "@/components/SubmitButton";
import { saveCompany } from "../actions";
import { getT } from "@/lib/i18n";

export default async function CompanyPage({ params, searchParams }: PageProps<"/companies/[id]">) {
  const t = await getT();
  const ctx = await requirePerm("admin", "view");
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  return (
    <div>
      <PageHeader module="admin" icon="companies" title={c.name} subtitle={c.is_parent ? t("الشركة الأم") : t("شركة تابعة")} />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} />
      {ctx.can("admin", "edit") && (
        <Card title={t("بيانات الشركة")}>
          <form action={saveCompany} className="space-y-4">
            <input type="hidden" name="id" value={c.id} />
            <CompanyFields v={c} />
            <SubmitButton>{t("حفظ")}</SubmitButton>
          </form>
        </Card>
      )}
      <DocumentsPanel entityType="company" entityId={c.id} companyId={c.id} back={`/companies/${c.id}`} />
    </div>
  );
}
