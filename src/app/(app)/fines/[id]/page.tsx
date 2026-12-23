import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { ButtonLink, Card, Dl, Kpi, PageHeader } from "@/components/ui";

type Entry = { kind: "fine" | "sticker" | "deduction"; month: string | null; amount: number };

/** One driver's fines and deductions, month by month. */
export default async function FineDetailsPage({ params }: PageProps<"/fines/[id]">) {
  await requirePerm("hr", "view");
  const { id } = await params;
  const { t, money, locale } = await getI18n();
  // The database decides who may read the record; a link may point at another company of the same person.
  const supabase = await createClient({ allCompanies: true });
  const [{ data: a }, { data }] = await Promise.all([
    supabase.from("traffic_fine_totals").select("*").eq("id", id).maybeSingle(),
    supabase.from("traffic_fine_entries").select("kind, month, amount").eq("account_id", id),
  ]);
  if (!a) notFound();

  const months = new Map<string, { fine: number; deduction: number }>();
  for (const e of (data ?? []) as Entry[]) {
    if (e.kind === "sticker") continue;
    const m = months.get(e.month ?? "") ?? { fine: 0, deduction: 0 };
    m[e.kind] += Number(e.amount);
    months.set(e.month ?? "", m);
  }
  const rows = [...months].sort(([x], [y]) => x.localeCompare(y));
  const label = (m: string) => (m ? new Date(`${m}T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" }) : t("قبل المتابعة الشهرية"));
  const left = Number(a.fines) - Number(a.deducted);

  return (
    <div>
      <PageHeader
        module="hr"
        icon="fine"
        title={a.driver_name || t("بدون اسم")}
        subtitle={t("تفاصيل المخالفات")}
        actions={
          <>
            {a.employee_id && <ButtonLink href={`/employees/${a.employee_id}`} variant="secondary" icon="employees">{t("ملف السائق")}</ButtonLink>}
            <ButtonLink href="/fines" variant="secondary">{t("كل المخالفات")}</ButtonLink>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="hr" icon="fine" label={t("إجمالي المخالفات")} value={money(a.fines)} />
        <Kpi module="hr" icon="ok" label={t("خُصم من السائقين")} value={money(a.deducted)} />
        <Kpi module="hr" icon="employees" label={t("باقٍ على السائقين")} value={money(left)} negative={left > 0} />
        <Kpi module="hr" icon="wallet" label={t("غير مسدد للمرور")} value={money(a.unpaid_balance)} negative={Number(a.unpaid_balance) > 0} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card pad={false}>
          <table className="w-full text-sm">
            <thead className="text-[12px] text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-start font-medium">{t("الشهر")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("مخالفة")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("خصم")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([m, r]) => (
                <tr key={m} className="border-t border-slate-100">
                  <td className="px-4 py-2.5">{label(m)}</td>
                  <td className="num px-4 py-2.5 text-end">{r.fine ? money(r.fine) : "—"}</td>
                  <td className="num px-4 py-2.5 text-end text-emerald-700">{r.deduction ? money(r.deduction) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card>
          <Dl
            rows={[
              [t("الرقم المدني"), <span key="c" dir="ltr">{a.civil_id ?? "—"}</span>],
              [t("رقم اللوحة"), <span key="p" dir="ltr">{a.plate_no ?? "—"}</span>],
              [t("الملصقات"), money(a.stickers)],
              [t("سدّدته الشركة"), money(Number(a.paid_fines) + Number(a.paid_stickers))],
              [t("ملاحظات"), a.notes ?? "—"],
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
