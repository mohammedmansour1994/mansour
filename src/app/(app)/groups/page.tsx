import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { formOptions } from "@/lib/options";
import { Card, Flash, Kpi, PageHeader, btnCls } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { GroupFields } from "@/components/GroupFields";
import { SubmitButton } from "@/components/SubmitButton";
import { createGroup } from "./actions";

export default async function GroupsPage({ searchParams }: PageProps<"/groups">) {
  const ctx = await requirePerm("operations", "view");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const [{ data: groups }, { data: drivers }, opts] = await Promise.all([
    supabase.from("driver_groups").select("id, name, area, platform, supervisor_id").order("name"),
    supabase.from("employees").select("group_id, status").eq("job_type", "driver").neq("status", "terminated").limit(20000),
    formOptions(),
  ]);
  const counts = new Map<string, number>();
  for (const d of drivers ?? []) if (d.group_id) counts.set(d.group_id, (counts.get(d.group_id) ?? 0) + 1);
  const supIds = (groups ?? []).map((g) => g.supervisor_id).filter(Boolean) as string[];
  const { data: sups } = supIds.length
    ? await supabase.from("employees").select("id, full_name_ar, full_name_en, phone").in("id", supIds)
    : { data: [] as { id: string; full_name_ar: string; full_name_en: string | null; phone: string | null }[] };
  const supMap = new Map((sups ?? []).map((s) => [s.id, s]));
  const rows = (groups ?? []).map((g) => {
    const s = g.supervisor_id ? supMap.get(g.supervisor_id) : undefined;
    return {
      id: g.id,
      name: g.name,
      supervisor: s ? (lang === "en" ? s.full_name_en || s.full_name_ar : s.full_name_ar) : "",
      phone: s?.phone ?? "",
      drivers: counts.get(g.id) ?? 0,
      area: g.area ?? "",
      platform: g.platform ? t(g.platform) : "",
    };
  });
  const unassigned = (drivers ?? []).filter((d) => !d.group_id).length;

  return (
    <div>
      <PageHeader
        module="operations"
        icon="groups"
        title={t("المجموعات والمشرفون")}
        subtitle={t("كل مجموعة سائقين لها مشرف مسؤول ورقم تواصل")}
      />
      <Flash error={typeof sp.error === "string" ? sp.error : undefined} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="operations" icon="groups" label={t("عدد المجموعات")} value={rows.length} />
        <Kpi module="operations" icon="employees" label={t("سائقون في مجموعات")} value={(drivers ?? []).length - unassigned} />
        <Kpi module="operations" icon="bad" label={t("سائقون بدون مجموعة")} value={unassigned} negative={unassigned > 0} href="/employees?type=driver" />
        <Kpi module="operations" icon="users" label={t("مجموعات بدون مشرف")} value={rows.filter((r) => !r.supervisor).length} />
      </div>
      <DataTable
        lang={lang}
        exportName="groups"
        rows={rows}
        columns={[
          { key: "name", label: t("المجموعة"), href: "/groups/{id}", bold: true },
          { key: "supervisor", label: t("المشرف") },
          { key: "phone", label: t("هاتف المشرف"), type: "ltr" },
          { key: "drivers", label: t("عدد السائقين"), type: "number" },
          { key: "area", label: t("المنطقة") },
          { key: "platform", label: t("المنصة") },
        ]}
        filters={[{ key: "platform", label: t("المنصة"), options: [...new Set(rows.map((r) => r.platform).filter(Boolean))].map((p) => ({ value: p, label: p })) }]}
      />

      {ctx.can("operations", "create") && ctx.profile.role !== "supervisor" && (
        <div className="mt-6">
          <Card title={t("إضافة مجموعة جديدة")} subtitle={t("المشرف يُضاف أولاً كموظف بنوع وظيفة «مشرف» من صفحة الموظفين، ثم يظهر هنا.")}>
            <form action={createGroup} className="space-y-4">
              <GroupFields companies={opts.company} supervisors={opts.supervisor} />
              <SubmitButton className={btnCls}>{t("إضافة المجموعة")}</SubmitButton>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
