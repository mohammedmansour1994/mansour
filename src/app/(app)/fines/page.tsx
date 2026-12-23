import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { ButtonLink, Card, Kpi, PageHeader } from "@/components/ui";
import { DataTable, type Column } from "@/components/DataTable";

const COLS =
  "id, company_id, employee_id, driver_name, civil_id, plate_no, match_status, paid_fines, paid_stickers, unpaid_balance, notes, fines, stickers, deducted, source_row";

type Account = {
  id: string; employee_id: string | null; driver_name: string | null; civil_id: string | null; plate_no: string | null;
  match_status: "civil_id" | "name" | "unmatched"; paid_fines: number; paid_stickers: number; unpaid_balance: number;
  notes: string | null; fines: number; stickers: number; deducted: number;
};

/** Traffic fines per driver: the total, what was deducted, and what is still owed. */
export default async function FinesPage() {
  const ctx = await requirePerm("hr", "view");
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const everywhere = await createClient({ allCompanies: true });
  const [{ data, error }, { data: loose }] = await Promise.all([
    supabase.from("traffic_fine_totals").select(COLS).order("source_row").limit(5000),
    // Lines with no company sit outside every company; the database shows them to the general manager only.
    everywhere.from("traffic_fine_totals").select(COLS).is("company_id", null).order("source_row").limit(500),
  ]);

  const toRow = (a: Account) => ({
    id: a.id,
    name: a.driver_name || t("بدون اسم"),
    civil: a.civil_id,
    plate: a.plate_no,
    fines: Number(a.fines),
    stickers: Number(a.stickers),
    deducted: Number(a.deducted),
    left: Number(a.fines) - Number(a.deducted),
    paid: Number(a.paid_fines) + Number(a.paid_stickers),
    unpaid: Number(a.unpaid_balance),
    link: a.match_status,
    notes: a.notes,
  });
  const rows = ((data ?? []) as Account[]).map(toRow);
  const looseRows = ((loose ?? []) as Account[]).map(toRow);
  const sum = (k: "fines" | "deducted" | "left" | "unpaid") => rows.reduce((s, r) => s + r[k], 0);

  const columns: Column[] = [
    { key: "name", label: t("السائق"), href: "/fines/{id}", bold: true },
    { key: "civil", label: t("الرقم المدني"), type: "ltr" },
    { key: "plate", label: t("رقم اللوحة"), type: "ltr" },
    { key: "fines", label: t("إجمالي المخالفات"), type: "money" },
    { key: "deducted", label: t("خُصم من السائقين"), type: "money" },
    { key: "left", label: t("باقٍ على السائقين"), type: "money" },
    { key: "stickers", label: t("الملصقات"), type: "money" },
    { key: "paid", label: t("سدّدته الشركة"), type: "money" },
    { key: "unpaid", label: t("غير مسدد للمرور"), type: "money" },
    {
      key: "link", label: t("الربط بالسائق"), type: "badge",
      badges: {
        civil_id: { label: t("بالرقم المدني"), tone: "green" },
        name: { label: t("بالاسم"), tone: "blue" },
        unmatched: { label: t("غير مربوط"), tone: "amber" },
      },
    },
    { key: "notes", label: t("ملاحظات") },
  ];
  const linkFilter = {
    key: "link", label: t("الربط بالسائق"),
    options: [
      { value: "civil_id", label: t("بالرقم المدني") },
      { value: "name", label: t("بالاسم") },
      { value: "unmatched", label: t("غير مربوط") },
    ],
  };

  return (
    <div>
      <PageHeader
        module="hr"
        icon="fine"
        title={t("المخالفات المرورية")}
        subtitle={t("المخالفات على كل سائق، وما خُصم منه، وما لم يُسدَّد للمرور")}
        actions={ctx.has("je.create") && <ButtonLink href="/finance/employee-txn?type=traffic_fine" icon="plus">{t("تسجيل مخالفة في الحسابات")}</ButtonLink>}
      />
      {error && <p className="mb-6 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-800 ring-1 ring-rose-200">{error.message}</p>}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="hr" icon="fine" label={t("إجمالي المخالفات")} value={money(sum("fines"))} />
        <Kpi module="hr" icon="ok" label={t("خُصم من السائقين")} value={money(sum("deducted"))} />
        <Kpi module="hr" icon="employees" label={t("باقٍ على السائقين")} value={money(sum("left"))} negative={sum("left") > 0} />
        <Kpi module="hr" icon="wallet" label={t("غير مسدد للمرور")} value={money(sum("unpaid"))} negative={sum("unpaid") > 0} />
      </div>
      <DataTable lang={lang} exportName="traffic-fines" rows={rows} columns={columns} filters={[linkFilter]} />
      {looseRows.length > 0 && (
        <div className="mt-6">
          <Card title={t("لم تُحدَّد شركتها")} subtitle={t("مخالفات في الملف لا يمكن ربطها بشركة أو سائق بشكل مؤكد. يراها المدير العام فقط.")}>
            <DataTable lang={lang} exportName="traffic-fines-unlinked" rows={looseRows} columns={columns} />
          </Card>
        </div>
      )}
    </div>
  );
}
