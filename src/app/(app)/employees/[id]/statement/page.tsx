import type { ReactNode } from "react";
import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { employeeStatement, type MoveType } from "@/lib/statement";
import { MOVE_TYPES, StatementNotes, StatementTable, StatementTotals } from "@/components/EmployeeStatement";
import { ButtonLink, Card, Dl, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { PrintButton } from "@/components/PrintButton";

/** One driver's or employee's full statement: fines, deductions, cash and account movements in one list. */
export default async function EmployeeStatementPage({ params, searchParams }: PageProps<"/employees/[id]/statement">) {
  const ctx = await requirePerm("hr", "view");
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang, money, locale } = await getI18n();
  const supabase = await createClient();
  const { data: emp } = await supabase.from("employees").select("id, company_id, full_name_ar, full_name_en, employee_no, civil_id").eq("id", id).maybeSingle();
  if (!emp) return <RecordElsewhere table="employees" id={id} back={`/employees/${id}/statement`} />;

  const st = await employeeStatement(supabase, id, emp.company_id);
  const type = typeof sp.type === "string" && sp.type in MOVE_TYPES ? (sp.type as MoveType) : null;
  const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const from = day(sp.from), to = day(sp.to);
  // Undated fines are older than the monthly tracking, so a start date puts them in the opening balance.
  const inPeriod = st.moves.filter((m) => m.date >= from && (!to || m.date <= to));
  const opening = from ? (st.moves.filter((m) => m.date < from).at(-1)?.balance ?? 0) : undefined;
  const shown = type ? inPeriod.filter((m) => m.type === type) : inPeriod;
  const count = (k: MoveType) => inPeriod.filter((m) => m.type === k).length;
  const href = (k?: MoveType) => {
    const q = new URLSearchParams({ ...(k && { type: k }), ...(from && { from }), ...(to && { to }) }).toString();
    return `/employees/${id}/statement${q ? `?${q}` : ""}`;
  };
  const chip = (on: boolean) =>
    `inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 transition ${on ? "bg-brand text-white ring-transparent" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"}`;
  const month = (m: string) => new Date(`${m}T00:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" });

  return (
    <div>
      <PageHeader
        module="hr"
        icon="wallet"
        title={`${t("كشف حساب")}: ${lang === "en" ? emp.full_name_en || emp.full_name_ar : emp.full_name_ar}`}
        subtitle={[emp.employee_no, emp.civil_id].filter(Boolean).join(" · ") || undefined}
        actions={
          <>
            {ctx.has("je.create") && <ButtonLink href={`/finance/employee-txn?type=deduction&employee=${id}`} icon="plus">{t("تسجيل حركة")}</ButtonLink>}
            {ctx.has("voucher.issue") && <ButtonLink href={`/finance/vouchers/receipt?employee=${id}`} variant="secondary" icon="receipt">{t("سند قبض")}</ButtonLink>}
            <ButtonLink href={`/employees/${id}`} variant="secondary" icon="employees">{t("البيانات الشخصية")}</ButtonLink>
            <PrintButton label={t("طباعة / PDF")} />
          </>
        }
      />
      <StatementNotes st={st} limited={!ctx.can("finance", "view") || !ctx.can("operations", "view")} />
      {/* The totals are up to today, so they step aside while a period is chosen. */}
      {!from && !to && <StatementTotals st={st} />}
      <div className="print:hidden">
        <FinanceFilters t={t} companies={[]} company={null} mode="range" values={{ from, to }} extra={type ? <input type="hidden" name="type" value={type} /> : undefined} />
      </div>
      <nav className="mb-4 flex flex-wrap gap-2 print:hidden" aria-label={t("النوع")}>
        <Link href={href()} scroll={false} className={chip(!type)} aria-current={!type ? "page" : undefined}>{t("الكل")} <span className="num opacity-70">{inPeriod.length}</span></Link>
        {(Object.keys(MOVE_TYPES) as MoveType[]).map((k) => (
          <Link key={k} href={href(k)} scroll={false} className={chip(type === k)} aria-current={type === k ? "page" : undefined}>
            {t(MOVE_TYPES[k].plural)} <span className="num opacity-70">{count(k)}</span>
          </Link>
        ))}
      </nav>
      <Card pad={false} className="overflow-hidden">
        <StatementTable moves={shown} balance={!type} opening={type ? undefined : opening} />
      </Card>
      {st.sheet.length > 0 && (
        <Card title={t("شيت خصومات طلبات شهر بشهر")} subtitle={t("إجمالي المتبقي عليه في آخر كل شهر كما في الشيت، شاملاً باقي المخالفات. الأرقام أرصدة ولا تُجمع.")}>
          <Dl
            rows={[
              ...st.sheet.map((d) => [month(d.month), money(d.total_due)] as [string, string]),
              ...(st.sheet[0].signed_amount != null ? [[t("المبلغ الموقّع عليه"), money(st.sheet[0].signed_amount)] as [string, string]] : []),
              ...(st.sheet[0].remarks ? [[t("ملاحظات"), <bdi key="r">{st.sheet[0].remarks}</bdi>] as [string, ReactNode]] : []),
            ]}
          />
        </Card>
      )}
      {(st.stickers > 0 || st.salaryDeductions.length > 0) && (
        <Card title={t("للعلم فقط، غير داخلة في الرصيد")}>
          <Dl
            rows={[
              ...(st.stickers > 0 ? [[t("الملصقات"), money(st.stickers)] as [string, string]] : []),
              ...st.salaryDeductions.map((s) => [`${t("خصم من راتب")} ${month(s.month)}${s.reason ? ` · ${s.reason}` : ""}`, money(s.amount)] as [string, string]),
            ]}
          />
        </Card>
      )}
    </div>
  );
}
