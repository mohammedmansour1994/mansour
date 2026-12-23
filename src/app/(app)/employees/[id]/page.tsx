import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { EMPLOYEE_SECTIONS } from "@/lib/fields";
import { EMP_STATUS_LABELS, JOB_TYPE_LABELS } from "@/lib/labels";
import { EntityForm } from "@/components/EntityForm";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { Badge, Card, ExpiryBadge, Flash, PageHeader, btnDangerCls } from "@/components/ui";
import { deleteEmployee, removeEmployeePhoto, setEmployeePhoto, updateEmployee } from "../actions";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { signedUrls } from "@/lib/storage";
import { getT } from "@/lib/i18n";
import { employeeStatement } from "@/lib/statement";
import { StatementNotes, StatementTable, StatementTotals } from "@/components/EmployeeStatement";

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
  if (!emp) return <RecordElsewhere table="employees" id={id} back={`/employees/${id}`} />;

  const group = emp.driver_groups as { id: string; name: string; supervisor_id: string | null } | null;
  const [{ data: supervisor }, { data: vehicle }, { data: history }, opts, st] = await Promise.all([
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
    employeeStatement(supabase, id, emp.company_id),
  ]);
  const LATEST = 8;

  const canEdit = ctx.can("hr", "edit");
  const photo = emp.photo_path ? (await signedUrls(supabase, [emp.photo_path])).get(emp.photo_path) : null;
  const record = emp as Record<string, unknown>;

  return (
    <div>
      <PageHeader module="hr" icon="employees"
        title={emp.full_name_ar}
        subtitle={`${t(JOB_TYPE_LABELS[emp.job_type])} · ${(emp.companies as { name: string } | null)?.name ?? ""}`}
        actions={
          <>
            <Badge tone={emp.status === "active" ? "green" : "amber"}>{t(EMP_STATUS_LABELS[emp.status])}</Badge>
            <Link href={`/employees/${emp.id}/statement`} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-fuchsia-700 ring-1 ring-fuchsia-200">
              <Icon name="wallet" className="h-4 w-4" /> {t("كشف الحساب")}
            </Link>
            <Link href={`/employees/${emp.id}/file`} className="bg-brand inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white">
              <Icon name="documents" className="h-4 w-4" /> {emp.job_type === "driver" ? t("ملف السائق الكامل") : t("ملف الموظف الكامل")}
            </Link>
            <Link href={`/employees/${emp.id}/payroll`} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-fuchsia-700 ring-1 ring-fuchsia-200">
              <Icon name="wallet" className="h-4 w-4" /> {t("الرواتب والإجازات ونهاية الخدمة")}
            </Link>
          </>
        }
      />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <div className="card rise mb-6 flex flex-col items-center gap-5 p-5 sm:flex-row md:p-6">
        {photo ? (
          <a href={photo} target="_blank" rel="noreferrer" title={t("عرض الصورة بالحجم الكامل")}>
            <Avatar name={emp.full_name_ar} src={photo} size={112} className="shadow-lg" />
          </a>
        ) : (
          <Avatar name={emp.full_name_ar} size={112} className="shadow-lg" />
        )}
        <div className="min-w-0 flex-1 text-center sm:text-start">
          <div className="text-xl font-bold text-slate-800">{emp.full_name_ar}</div>
          {emp.full_name_en && <div className="text-sm text-slate-500" dir="ltr">{emp.full_name_en}</div>}
          <div className="mt-1 text-sm text-slate-500">
            {emp.employee_no ? `#${emp.employee_no} · ` : ""}{t(JOB_TYPE_LABELS[emp.job_type])}{group ? ` · ${group.name}` : ""}
          </div>
          {ctx.has("ledger.view") && (
            <Link href={`/finance/ledgers/employee/${emp.id}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
              <Icon name="wallet" className="h-4 w-4" /> {t("كشف الحساب المالي")}
            </Link>
          )}
        </div>
        {canEdit && (
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <form action={setEmployeePhoto} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={emp.id} />
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
                <Icon name="camera" className="h-4 w-4" />
                <input type="file" name="photo" accept="image/*" capture="user" required className="max-w-[11rem] text-xs file:hidden" />
              </label>
              <button className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
                {photo ? t("تغيير الصورة") : t("رفع صورة")}
              </button>
            </form>
            {photo && (
              <form action={removeEmployeePhoto}>
                <input type="hidden" name="id" value={emp.id} />
                <button className="text-xs text-slate-500 hover:text-rose-600 hover:underline">{t("حذف الصورة")}</button>
              </form>
            )}
          </div>
        )}
      </div>

      {(emp.job_type === "driver" || st.moves.length > 0) && (
        <section id="statement" className="scroll-mt-24">
          <StatementNotes st={st} limited={!ctx.can("finance", "view") || !ctx.can("operations", "view")} />
          <StatementTotals st={st} />
          <Card
            title={t("كشف الحساب")}
            subtitle={st.moves.length > LATEST ? `${t("آخر الحركات")} (${LATEST} ${t("من")} ${st.moves.length})` : undefined}
            pad={false}
            className="overflow-hidden"
            actions={<Link href={`/employees/${emp.id}/statement`} className="text-sm font-semibold text-brand hover:underline">{t("الكشف الكامل والطباعة")}</Link>}
          >
            <StatementTable moves={st.moves.slice(-LATEST)} totals={st.moves.length <= LATEST} />
          </Card>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={t("التشغيل")}>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">{t("المجموعة")}</dt><dd>{group ? <Link className="text-indigo-700 underline" href={`/groups/${group.id}`}>{group.name}</Link> : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("المشرف المسؤول")}</dt><dd>{supervisor ? supervisor.full_name_ar : "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("هاتف المشرف")}</dt><dd dir="ltr">{supervisor?.phone ?? "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("السيارة المستلمة")}</dt><dd>{vehicle ? <Link className="text-indigo-700 underline" href={`/vehicles/${vehicle.id}`}>{vehicle.plate_no} {vehicle.make ?? ""}</Link> : "—"}</dd></div>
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
