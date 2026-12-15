import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { Card, Flash, PageHeader, Table, Td } from "@/components/ui";
import { GroupFields } from "@/components/GroupFields";
import { SubmitButton } from "@/components/SubmitButton";
import { createGroup } from "./actions";

export default async function GroupsPage({ searchParams }: PageProps<"/groups">) {
  const ctx = await requirePerm("operations", "view");
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: groups }, { data: drivers }, opts] = await Promise.all([
    supabase.from("driver_groups").select("id, name, area, platform, supervisor_id, companies(name)").order("name"),
    supabase.from("employees").select("group_id").eq("job_type", "driver").neq("status", "terminated"),
    formOptions(),
  ]);
  const counts = new Map<string, number>();
  for (const d of drivers ?? []) if (d.group_id) counts.set(d.group_id, (counts.get(d.group_id) ?? 0) + 1);
  const supName = new Map(opts.supervisor.map((o) => [o.value, o.label]));
  // Supervisors' phones for the table
  const supIds = (groups ?? []).map((g) => g.supervisor_id).filter(Boolean) as string[];
  const { data: sups } = supIds.length
    ? await supabase.from("employees").select("id, full_name_ar, phone").in("id", supIds)
    : { data: [] as { id: string; full_name_ar: string; phone: string | null }[] };
  const supMap = new Map((sups ?? []).map((s) => [s.id, s]));

  return (
    <div>
      <PageHeader title="المجموعات والمشرفون" subtitle={`${groups?.length ?? 0} مجموعة`} />
      <Flash error={typeof sp.error === "string" ? sp.error : undefined} />
      <Table head={["المجموعة", "المشرف", "هاتف المشرف", "عدد السائقين", "المنطقة", "المنصة"]} empty={!groups?.length}>
        {(groups ?? []).map((g) => {
          const sup = g.supervisor_id ? supMap.get(g.supervisor_id) : undefined;
          return (
            <tr key={g.id} className="hover:bg-slate-50">
              <Td><Link href={`/groups/${g.id}`} className="font-medium text-teal-700 hover:underline">{g.name}</Link></Td>
              <Td>{sup?.full_name_ar ?? (g.supervisor_id ? supName.get(g.supervisor_id) : "—") ?? "—"}</Td>
              <Td><span dir="ltr">{sup?.phone ?? "—"}</span></Td>
              <Td>{counts.get(g.id) ?? 0}</Td>
              <Td>{g.area ?? "—"}</Td>
              <Td>{g.platform ?? "—"}</Td>
            </tr>
          );
        })}
      </Table>

      {ctx.can("operations", "create") && ctx.profile.role !== "supervisor" && (
        <div className="mt-6">
          <Card title="إضافة مجموعة جديدة">
            <form action={createGroup} className="space-y-4">
              <GroupFields companies={opts.company} supervisors={opts.supervisor} />
              <SubmitButton>إضافة المجموعة</SubmitButton>
            </form>
            <p className="mt-3 text-xs text-slate-500">
              المشرف يُضاف أولاً كموظف بنوع وظيفة &quot;مشرف&quot; من صفحة الموظفين، ثم يظهر هنا.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
