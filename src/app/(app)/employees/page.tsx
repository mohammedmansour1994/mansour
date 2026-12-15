import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { EMP_STATUS_LABELS, JOB_TYPE_LABELS } from "@/lib/labels";
import { Badge, ButtonLink, ExpiryBadge, PageHeader, Table, Td, btnSecondaryCls, inputCls } from "@/components/ui";

export default async function EmployeesPage({ searchParams }: PageProps<"/employees">) {
  const ctx = await requirePerm("hr", "view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  // strip characters that have meaning in PostgREST filter syntax
  const safeQ = q.replace(/[,()%*\\.:]/g, " ").trim();
  const type = typeof sp.type === "string" ? sp.type : "";
  const company = typeof sp.company === "string" ? sp.company : "";
  const group = typeof sp.group === "string" ? sp.group : "";
  const status = typeof sp.status === "string" ? sp.status : "";

  const supabase = await createClient();
  let query = supabase
    .from("employees")
    .select(
      "id, full_name_ar, employee_no, job_type, status, phone, residency_expiry, license_expiry, companies(name), driver_groups!employees_group_fk(name)",
    )
    .order("full_name_ar")
    .limit(500);
  if (safeQ)
    query = query.or(
      ["full_name_ar", "full_name_en", "phone", "civil_id", "employee_no"].map((c) => `${c}.ilike.*${safeQ}*`).join(","),
    );
  if (type) query = query.eq("job_type", type);
  if (company) query = query.eq("company_id", company);
  if (group) query = query.eq("group_id", group);
  if (status) query = query.eq("status", status);
  const [{ data: rows }, opts] = await Promise.all([query, formOptions()]);

  return (
    <div>
      <PageHeader
        title="الموظفون والسائقون"
        subtitle={`${rows?.length ?? 0} سجل`}
        actions={ctx.can("hr", "create") && <ButtonLink href="/employees/new">+ إضافة موظف / سائق</ButtonLink>}
      />
      <form className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-6">
        <input name="q" defaultValue={q} placeholder="بحث: اسم، هاتف، رقم مدني…" className={`${inputCls} col-span-2`} />
        <select name="type" defaultValue={type} className={inputCls}>
          <option value="">كل الوظائف</option>
          {Object.entries(JOB_TYPE_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <select name="status" defaultValue={status} className={inputCls}>
          <option value="">كل الحالات</option>
          {Object.entries(EMP_STATUS_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <select name="group" defaultValue={group} className={inputCls}>
          <option value="">كل المجموعات</option>
          {opts.group.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {ctx.companies.length > 1 ? (
          <select name="company" defaultValue={company} className={inputCls}>
            <option value="">كل الشركات</option>
            {opts.company.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        ) : <span />}
        <button className={btnSecondaryCls}>تصفية</button>
      </form>

      <Table head={["الاسم", "الرقم الوظيفي", "الوظيفة", "المجموعة", "الهاتف", "الحالة", "انتهاء الإقامة", "انتهاء الرخصة"]} empty={!rows?.length}>
        {(rows ?? []).map((r) => {
          const grp = r.driver_groups as unknown as { name: string } | null;
          return (
            <tr key={r.id} className="hover:bg-slate-50">
              <Td>
                <Link href={`/employees/${r.id}`} className="font-medium text-teal-700 hover:underline">{r.full_name_ar}</Link>
              </Td>
              <Td>{r.employee_no ?? "—"}</Td>
              <Td>{JOB_TYPE_LABELS[r.job_type]}</Td>
              <Td>{grp?.name ?? "—"}</Td>
              <Td><span dir="ltr">{r.phone ?? "—"}</span></Td>
              <Td>
                <Badge tone={r.status === "active" ? "green" : r.status === "terminated" ? "red" : "amber"}>{EMP_STATUS_LABELS[r.status]}</Badge>
              </Td>
              <Td><ExpiryBadge date={r.residency_expiry} /></Td>
              <Td><ExpiryBadge date={r.license_expiry} /></Td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
