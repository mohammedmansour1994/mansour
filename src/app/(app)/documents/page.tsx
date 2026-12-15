import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { signedUrls } from "@/lib/storage";
import { ENTITY_LABELS } from "@/lib/labels";
import { dateInDays } from "@/lib/expiries";
import { Kpi, PageHeader } from "@/components/ui";
import { DataTable } from "@/components/DataTable";

export default async function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  const ctx = await requirePerm("documents", "view");
  const sp = await searchParams;
  const { t, lang, date } = await getI18n();
  const expiring = sp.expiring === "1";
  const supabase = await createClient();

  let query = supabase.from("documents").select("*").order("created_at", { ascending: false }).limit(5000);
  if (expiring) query = query.lte("expiry_date", dateInDays(30)).order("expiry_date");
  const { data: docs } = await query;

  const empIds = (docs ?? []).filter((d) => d.entity_type === "employee").map((d) => d.entity_id);
  const vehIds = (docs ?? []).filter((d) => d.entity_type === "vehicle").map((d) => d.entity_id);
  const [{ data: emps }, { data: vehs }] = await Promise.all([
    empIds.length ? supabase.from("employees").select("id, full_name_ar, full_name_en").in("id", empIds) : Promise.resolve({ data: [] }),
    vehIds.length ? supabase.from("vehicles").select("id, plate_no").in("id", vehIds) : Promise.resolve({ data: [] }),
  ]);
  const names = new Map<string, string>();
  for (const e of (emps ?? []) as { id: string; full_name_ar: string; full_name_en: string | null }[])
    names.set(e.id, lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar);
  for (const v of (vehs ?? []) as { id: string; plate_no: string }[]) names.set(v.id, `${t("سيارة")} ${v.plate_no}`);
  for (const c of ctx.companies) names.set(c.id, lang === "en" ? c.name_en || c.name : c.name);
  const urls = await signedUrls(supabase, (docs ?? []).map((d) => d.file_path).filter(Boolean));
  const href = (k: string, id: string) => (k === "employee" ? `/employees/${id}` : k === "vehicle" ? `/vehicles/${id}` : `/companies/${id}`);
  const soon = dateInDays(30);
  const today = dateInDays(0);

  const rows = (docs ?? []).map((d) => ({
    id: d.id,
    type: t(d.doc_type),
    entity: d.entity_type,
    who: names.get(d.entity_id) ?? t(ENTITY_LABELS[d.entity_type]),
    who_href: href(d.entity_type, d.entity_id),
    no: d.doc_no ?? "",
    expiry: d.expiry_date,
    file: d.file_path && urls.get(d.file_path) ? d.file_name ?? t("فتح") : "",
    url: d.file_path ? urls.get(d.file_path) ?? "" : "",
    added: date(d.created_at),
  }));

  return (
    <div>
      <PageHeader
        module="documents"
        icon="documents"
        title={expiring ? t("مستندات منتهية أو تنتهي قريباً") : t("المستندات")}
        subtitle={t("لإضافة مستند افتح ملف الموظف أو السيارة أو الشركة")}
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="documents" icon="documents" label={t("إجمالي المستندات")} value={rows.length} href="/documents" />
        <Kpi module="documents" icon="bad" label={t("منتهية")} value={rows.filter((r) => r.expiry && r.expiry < today).length} negative href="/documents?expiring=1" />
        <Kpi module="documents" icon="clock" label={t("تنتهي خلال 30 يوماً")} value={rows.filter((r) => r.expiry && r.expiry >= today && r.expiry <= soon).length} href="/documents?expiring=1" />
      </div>
      <DataTable
        lang={lang}
        exportName="documents"
        rows={rows}
        columns={[
          { key: "type", label: t("النوع"), bold: true },
          { key: "who", label: t("الخاص بـ"), href: "{who_href}" },
          { key: "no", label: t("الرقم"), type: "ltr" },
          { key: "expiry", label: t("تاريخ الانتهاء"), type: "expiry" },
          { key: "file", label: t("الملف"), href: "{url}" },
          { key: "added", label: t("أضيف في") },
        ]}
        filters={[
          { key: "entity", label: t("الخاص بـ"), options: Object.entries(ENTITY_LABELS).map(([value, l]) => ({ value, label: t(l) })) },
          { key: "type", label: t("النوع"), options: [...new Set(rows.map((r) => r.type))].map((x) => ({ value: x, label: x })) },
        ]}
      />
    </div>
  );
}
