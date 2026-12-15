import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { Card, Flash, PageHeader } from "@/components/ui";
import { CompanyFields } from "@/components/CompanyFields";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { SubmitButton } from "@/components/SubmitButton";
import { saveCompany } from "../actions";

export default async function CompanyPage({ params, searchParams }: PageProps<"/companies/[id]">) {
  const ctx = await requirePerm("admin", "view");
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: c } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  return (
    <div>
      <PageHeader title={c.name} subtitle={c.is_parent ? "الشركة الأم" : "شركة تابعة"} />
      <Flash ok={sp.ok ? "تم الحفظ." : undefined} />
      {ctx.can("admin", "edit") && (
        <Card title="بيانات الشركة">
          <form action={saveCompany} className="space-y-4">
            <input type="hidden" name="id" value={c.id} />
            <CompanyFields v={c} />
            <SubmitButton>حفظ</SubmitButton>
          </form>
        </Card>
      )}
      <DocumentsPanel entityType="company" entityId={c.id} companyId={c.id} back={`/companies/${c.id}`} />
    </div>
  );
}
