import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { EMP_STATUS_LABELS, JOB_TYPE_LABELS } from "@/lib/labels";
import { ButtonLink, Kpi, PageHeader } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { signedUrls } from "@/lib/storage";
import { dateInDays } from "@/lib/expiries";

export default async function EmployeesPage({ searchParams }: PageProps<"/employees">) {
  const ctx = await requirePerm("hr", "view");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase
    .from("employees")
    .select(
      "id, full_name_ar, full_name_en, employee_no, job_type, status, phone, nationality, photo_path, residency_expiry, license_expiry, company_id, driver_groups!employees_group_fk(name)",
    )
    .order("full_name_ar")
    .limit(10000);
  const cname = new Map(ctx.companies.map((c) => [c.id, lang === "en" ? c.name_en || c.name : c.name]));
  const photos = await signedUrls(supabase, (data ?? []).map((r) => r.photo_path).filter(Boolean) as string[]);
  const rows = (data ?? []).map((r) => ({
    id: r.id,
    photo: r.photo_path ? (photos.get(r.photo_path) ?? "") : "",
    name: lang === "en" ? r.full_name_en || r.full_name_ar : r.full_name_ar,
    no: r.employee_no ?? "",
    job: r.job_type,
    group: (r.driver_groups as unknown as { name: string } | null)?.name ?? "",
    phone: r.phone ?? "",
    nationality: r.nationality ?? "",
    company: cname.get(r.company_id) ?? "",
    status: r.status,
    residency: r.residency_expiry,
    license: r.license_expiry,
  }));
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const badge = (m: Record<string, string>, tones: Record<string, "green" | "amber" | "red" | "slate" | "blue" | "violet">) =>
    Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { label: t(v), tone: tones[k] ?? "slate" }]));
  const opts = (m: Record<string, string>) => Object.entries(m).map(([value, l]) => ({ value, label: t(l) }));
  const initialType = typeof sp.type === "string" ? sp.type : "";
  // The same list opened for one job: renewing residencies, or each person's leave
  const view = sp.view === "residency" || sp.view === "leave" ? sp.view : "";
  const soon = dateInDays(60);
  const listed =
    view === "residency"
      ? rows.filter((r) => r.status !== "terminated" && r.residency && r.residency <= soon).sort((a, b) => String(a.residency).localeCompare(String(b.residency)))
      : view === "leave"
        ? rows.filter((r) => r.status !== "terminated")
        : initialType
          ? rows.filter((r) => r.job === initialType)
          : rows;
  const title = view === "residency" ? t("تجديد الإقامات") : view === "leave" ? t("الإجازات") : initialType === "driver" ? t("السائقون") : t("الموظفون والسائقون");
  const subtitle =
    view === "residency"
      ? t("الإقامات المنتهية أو التي تنتهي خلال 60 يوماً، الأقرب أولاً")
      : view === "leave"
        ? t("اضغط على اسم الموظف لتسجيل إجازة أو معرفة رصيده")
        : t("الملف الكامل لكل موظف وسائق مع المستندات وتواريخ الانتهاء");

  return (
    <div>
      <PageHeader
        module="hr"
        icon="employees"
        title={title}
        subtitle={subtitle}
        actions={ctx.can("hr", "create") && <ButtonLink href="/employees/new" icon="plus">{t("إضافة موظف / سائق")}</ButtonLink>}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="hr" icon="employees" label={t("إجمالي السجلات")} value={rows.length} />
        <Kpi module="hr" icon="vehicles" label={t("سائقون نشطون")} value={count((r) => r.job === "driver" && r.status === "active")} />
        <Kpi module="hr" icon="groups" label={t("مشرفون وإداريون")} value={count((r) => r.job !== "driver" && r.status === "active")} />
        <Kpi module="hr" icon="clock" label={t("في إجازة أو موقوف")} value={count((r) => r.status === "on_leave" || r.status === "suspended")} />
      </div>
      <DataTable
        key={`${view}${initialType}`}
        lang={lang}
        exportName="employees"
        rows={listed}
        columns={[
          { key: "name", label: t("الاسم"), href: view === "leave" ? "/employees/{id}/payroll#leave" : "/employees/{id}", bold: true, avatar: "photo" },
          { key: "no", label: t("الرقم الوظيفي"), type: "ltr" },
          { key: "job", label: t("الوظيفة"), type: "badge", badges: badge(JOB_TYPE_LABELS, { driver: "blue", supervisor: "violet", admin: "slate" }) },
          { key: "group", label: t("المجموعة") },
          { key: "phone", label: t("الهاتف"), type: "ltr" },
          ...(ctx.companies.length > 1 ? [{ key: "company", label: t("الشركة") }] : []),
          { key: "status", label: t("الحالة"), type: "badge" as const, badges: badge(EMP_STATUS_LABELS, { active: "green", on_leave: "amber", suspended: "amber", terminated: "red" }) },
          { key: "residency", label: t("انتهاء الإقامة"), type: "expiry" as const },
          { key: "license", label: t("انتهاء الرخصة"), type: "expiry" as const },
        ]}
        filters={[
          { key: "job", label: t("الوظيفة"), options: opts(JOB_TYPE_LABELS) },
          { key: "status", label: t("الحالة"), options: opts(EMP_STATUS_LABELS) },
          { key: "group", label: t("المجموعة"), options: [...new Set(rows.map((r) => r.group).filter(Boolean))].map((g) => ({ value: g, label: g })) },
          ...(ctx.companies.length > 1 ? [{ key: "company", label: t("الشركة"), options: [...cname.values()].map((c) => ({ value: c, label: c })) }] : []),
        ]}
      />
    </div>
  );
}
