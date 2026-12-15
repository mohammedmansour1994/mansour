import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { Badge, Card, Flash, PageHeader, Table, Td } from "@/components/ui";
import { CompanyFields } from "@/components/CompanyFields";
import { SubmitButton } from "@/components/SubmitButton";
import { saveCompany } from "./actions";

export default async function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  const ctx = await requirePerm("admin", "view");
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: companies } = await supabase.from("companies").select("*").order("is_parent", { ascending: false }).order("name");
  return (
    <div>
      <PageHeader title="الشركات" subtitle="الشركة الأم والشركات التابعة" />
      <Flash ok={sp.ok ? "تم الحفظ." : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />
      <Table head={["الشركة", "بالإنجليزي", "السجل التجاري", ""]} empty={!companies?.length}>
        {(companies ?? []).map((c) => (
          <tr key={c.id}>
            <Td><Link href={`/companies/${c.id}`} className="font-medium text-teal-700 hover:underline">{c.name}</Link></Td>
            <Td><span dir="ltr">{c.name_en ?? "—"}</span></Td>
            <Td>{c.cr_number ?? "—"}</Td>
            <Td>{c.is_parent ? <Badge tone="teal">الشركة الأم</Badge> : <Badge>تابعة</Badge>}</Td>
          </tr>
        ))}
      </Table>
      {ctx.can("admin", "edit") && (
        <div className="mt-6">
          <Card title="إضافة شركة تابعة">
            <form action={saveCompany} className="space-y-4">
              <CompanyFields />
              <SubmitButton>إضافة</SubmitButton>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
