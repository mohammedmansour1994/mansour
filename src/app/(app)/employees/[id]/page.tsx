import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { EMPLOYEE_SECTIONS } from "@/lib/fields";
import { EMP_STATUS_LABELS, JOB_TYPE_LABELS } from "@/lib/labels";
import { EntityForm } from "@/components/EntityForm";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { Badge, Card, ExpiryBadge, Flash, PageHeader, btnDangerCls } from "@/components/ui";
import { deleteEmployee, updateEmployee } from "../actions";
import { getT } from "@/lib/i18n";

const EXPIRIES: [string, string][] = [
  ["residency_expiry", "الإقامة"],
  ["civil_id_expiry", "البطاقة المدنية"],
  ["passport_expiry", "الجواز"],
  ["work_permit_expiry", "إذن العمل"],
  ["health_insurance_expiry", "الضمان الصحي"],
  ["license_expiry", "رخصة القيادة"],
];

export default async function EmployeePage({ params, searchParams }: PageProps<"/employees/[id]">) {
  const t = await getT();
  const ctx = await requirePerm("hr", "view");
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: emp } = await supabase
    .from("employees")
    .select("*, companies(name), driver_groups!employees_group_fk(id, name, supervisor_id)")
    .eq("id", id)
    .maybeSingle();
  if (!emp) notFound();

  const group = emp.driver_groups as { id: string; name: string; supervisor_id: string | null } | null;
  const [{ data: supervisor }, { data: vehicle }, { data: history }, opts] = await Promise.all([
    group?.supervisor_id
      ? supabase.from("employees").select("id, full_name_ar, phone").eq("id", group.supervisor_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("vehicles").select("id, plate_no, make, model").eq("current_driver_id", id).maybeSingle(),
    supabase
      .from("group_history")
      .select("moved_at, driver_groups(name)")
      .eq("employee_id", id)
      .order("moved_at", { ascending: false })
      .limit(10),
    formOptions(),
  ]);

  const canEdit = ctx.can("hr", "edit");
  const record = emp as Record<string, unknown>;

  return (
    <div>
      <PageHeader module="hr" icon="employees"
        title={emp.full_name_ar}
        subtitle={`${t(JOB_TYPE_LABELS[emp.job_type])} · ${(emp.companies as { name: string } | null)?.name ?? ""}`}
        actions={<Badge tone={emp.status === "active" ? "green" : "amber"}>{t(EMP_STATUS_LABELS[emp.status])}</Badge>}
      />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={t("التشغيل")}>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">{t("المجموعة")}</dt><dd>{group ? <Link className="text-teal-700 underline" href={`/groups/${group.id}`}>{group.name}</Link> : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("المشرف المسؤول")}</dt><dd>{supervisor ? supervisor.full_name_ar : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("هاتف المشرف")}</dt><dd dir="ltr">{supervisor?.phone ?? "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("السيارة المستلمة")}</dt><dd>{vehicle ? <Link className="text-teal-700 underline" href={`/vehicles/${vehicle.id}`}>{vehicle.plate_no} {vehicle.make ?? ""}</Link> : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("الهاتف")}</dt><dd dir="ltr">{emp.phone ?? "—"}</dd></div>
          </dl>
        </Card>
        <Card title={t("تواريخ الانتهاء")}>
          <dl className="space-y-2 text-sm">
            {EXPIRIES.map(([k, l]) => (
              <div key={k} className="flex items-center justify-between"><dt className="text-slate-500">{t(l)}</dt><dd><ExpiryBadge date={record[k] as string | null} /></dd></div>
            ))}
          </dl>
        </Card>
        <Card title={t("سجل المجموعات")}>
          <ul className="space-y-1 text-sm">
            {(history ?? []).map((h, i) => (
              <li key={i} className="flex justify-between">
                <span>{(h.driver_groups as unknown as { name: string } | null)?.name ?? t("بدون مجموعة")}</span>
                <span className="text-slate-500">{new Date(h.moved_at).toLocaleDateString("ar-KW-u-nu-latn")}</span>
              </li>
            ))}
            {!history?.length && <li className="text-slate-500">{t("لا يوجد")}</li>}
          </ul>
        </Card>
      </div>

      <DocumentsPanel entityType="employee" entityId={emp.id} companyId={emp.company_id} back={`/employees/${emp.id}`} />

      <h2 className="mb-3 text-lg font-semibold">{canEdit ? t("تعديل البيانات") : t("البيانات")}</h2>
      {canEdit ? (
        <EntityForm sections={EMPLOYEE_SECTIONS} action={updateEmployee} values={record} dynamicOptions={opts} hidden={{ id: emp.id }} />
      ) : (
        <ReadOnly record={record} />
      )}

      {ctx.can("hr", "delete") && (
        <form action={deleteEmployee} className="mt-8">
          <input type="hidden" name="id" value={emp.id} />
          <button className={btnDangerCls}>{t("حذف هذا السجل نهائياً")}</button>
        </form>
      )}
    </div>
  );
}

async function ReadOnly({ record }: { record: Record<string, unknown> }) {
  const t = await getT();
  return (
    <>
      {EMPLOYEE_SECTIONS.map((s) => (
        <Card key={s.title} title={t(s.title)}>
          <dl className="grid grid-cols-1 gap-3 text-sm md:grid-cols-3">
            {s.fields
              .filter((f) => !f.dynamic)
              .map((f) => {
                const v = record[f.name];
                const shown = v == null || v === "" ? "—" : f.options ? t(f.options[String(v)] ?? String(v)) : String(v);
                return (
                  <div key={f.name}>
                    <dt className="text-slate-500">{t(f.label)}</dt>
                    <dd className="font-medium">{shown}</dd>
                  </div>
                );
              })}
          </dl>
        </Card>
      ))}
    </>
  );
}
