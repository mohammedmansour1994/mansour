import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { Badge, Card, Flash, PageHeader, Table, Td } from "@/components/ui";
import { CompanyFields } from "@/components/CompanyFields";
import { SubmitButton } from "@/components/SubmitButton";
import { saveCompany } from "./actions";
import { getT } from "@/lib/i18n";

export default async function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  const t = await getT();
  const ctx = await requirePerm("admin", "view");
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("*").order("is_parent", { ascending: false }).order("name");
  return (
    <div>
      <PageHeader module="admin" icon="companies" title={t("الشركات")} subtitle={t("الشركة الأم والشركات التابعة")} />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />
      <Table head={[t("الشركة"), t("بالإنجليزي"), t("السجل التجاري"), ""]} empty={!companies?.length}>
        {(companies ?? []).map((c) => (
          <tr key={c.id}>
            <Td><Link href={`/companies/${c.id}`} className="font-medium text-indigo-700 hover:underline">{c.name}</Link></Td>
            <Td><span dir="ltr">{c.name_en ?? "—"}</span></Td>
            <Td>{c.cr_number ?? "—"}</Td>
            <Td>{c.is_parent ? <Badge tone="indigo">{t("الشركة الأم")}</Badge> : <Badge>{t("تابعة")}</Badge>}</Td>
          </tr>
        ))}
      </Table>
      {ctx.can("admin", "edit") && (
        <div className="mt-6">
          <Card title={t("إضافة شركة تابعة")}>
            <form action={saveCompany} className="space-y-4">
              <CompanyFields />
              <SubmitButton>{t("إضافة")}</SubmitButton>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
