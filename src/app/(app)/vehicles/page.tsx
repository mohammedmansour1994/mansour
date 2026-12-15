import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { OWNERSHIP_LABELS, VEHICLE_STATUS_LABELS, VEHICLE_TYPE_LABELS } from "@/lib/labels";
import { ButtonLink, Kpi, PageHeader } from "@/components/ui";
import { DataTable } from "@/components/DataTable";

export default async function VehiclesPage() {
  const ctx = await requirePerm("fleet", "view");
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase
    .from("vehicles")
    .select("id, plate_no, vehicle_type, make, model, year, ownership, status, monthly_rent, registration_expiry, insurance_expiry, current_driver_id, employees!vehicles_current_driver_id_fkey(id, full_name_ar, full_name_en)")
    .order("plate_no")
    .limit(10000);
  const rows = (data ?? []).map((r) => {
    const d = r.employees as unknown as { id: string; full_name_ar: string; full_name_en: string | null } | null;
    return {
      id: r.id,
      plate: r.plate_no,
      type: r.vehicle_type,
      model: [r.make, r.model, r.year].filter(Boolean).join(" "),
      ownership: r.ownership,
      rent: r.monthly_rent != null ? Number(r.monthly_rent) : null,
      driver: d ? (lang === "en" ? d.full_name_en || d.full_name_ar : d.full_name_ar) : t("غير مسلّمة"),
      driver_id: d?.id ?? "",
      status: r.status,
      registration: r.registration_expiry,
      insurance: r.insurance_expiry,
    };
  });
  const active = rows.filter((r) => r.status === "active");
  const rentTotal = rows.filter((r) => r.status !== "returned").reduce((s, r) => s + (r.rent ?? 0), 0);
  const badge = (m: Record<string, string>, tones: Record<string, "green" | "amber" | "red" | "slate" | "blue" | "violet">) =>
    Object.fromEntries(Object.entries(m).map(([k, v]) => [k, { label: t(v), tone: tones[k] ?? "slate" }]));
  const opts = (m: Record<string, string>) => Object.entries(m).map(([value, l]) => ({ value, label: t(l) }));

  return (
    <div>
      <PageHeader
        module="fleet"
        icon="vehicles"
        title={t("الأسطول")}
        subtitle={t("بيانات السيارات وصورها والسائق المستلم لكل سيارة")}
        actions={ctx.can("fleet", "create") && <ButtonLink href="/vehicles/new" icon="plus">{t("إضافة سيارة")}</ButtonLink>}
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="fleet" icon="vehicles" label={t("إجمالي المركبات")} value={rows.length} />
        <Kpi module="fleet" icon="ok" label={t("تعمل الآن")} value={active.length} />
        <Kpi module="fleet" icon="bad" label={t("سيارات بدون سائق")} value={active.filter((r) => !r.driver_id).length} negative={active.some((r) => !r.driver_id)} />
        <Kpi module="fleet" icon="money" label={t("إجمالي الإيجار الشهري")} value={money(rentTotal)} />
      </div>
      <DataTable
        lang={lang}
        currency={t("د.ك")}
        exportName="vehicles"
        rows={rows}
        columns={[
          { key: "plate", label: t("اللوحة"), href: "/vehicles/{id}", bold: true, type: "ltr" },
          { key: "type", label: t("النوع"), type: "badge", badges: badge(VEHICLE_TYPE_LABELS, { car: "blue", motorbike: "violet", van: "slate" }) },
          { key: "model", label: t("الماركة / الموديل") },
          { key: "ownership", label: t("الملكية"), type: "badge", badges: badge(OWNERSHIP_LABELS, { owned: "green", rented: "amber" }) },
          { key: "rent", label: t("الإيجار الشهري"), type: "money" },
          { key: "driver", label: t("السائق الحالي") },
          { key: "status", label: t("الحالة"), type: "badge", badges: badge(VEHICLE_STATUS_LABELS, { active: "green", maintenance: "amber", stopped: "red", returned: "slate" }) },
          { key: "registration", label: t("انتهاء الاستمارة"), type: "expiry" },
          { key: "insurance", label: t("انتهاء التأمين"), type: "expiry" },
        ]}
        filters={[
          { key: "status", label: t("الحالة"), options: opts(VEHICLE_STATUS_LABELS) },
          { key: "type", label: t("النوع"), options: opts(VEHICLE_TYPE_LABELS) },
          { key: "ownership", label: t("الملكية"), options: opts(OWNERSHIP_LABELS) },
        ]}
      />
    </div>
  );
}
