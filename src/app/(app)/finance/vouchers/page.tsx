import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { lastMonths, pickCompany, sp1, todayIso } from "@/lib/gl";
import { PAY_METHODS } from "@/lib/spend";
import { ButtonLink, Flash, Kpi, PageHeader } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { DataTable } from "@/components/DataTable";

export default async function VouchersPage({ searchParams }: PageProps<"/finance/vouchers">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  if (!ctx.can("finance", "view") && !ctx.has("voucher.issue")) return <Flash error={t("لا تملك صلاحية لفتح تلك الصفحة.")} />;
  const supabase = await createClient();
  const company = pickCompany(sp, ctx.companies);
  const from = sp1(sp, "from") || lastMonths(3)[0].from;
  const to = sp1(sp, "to") || todayIso();
  const type = sp1(sp, "type");
  let q = supabase
    .from("vouchers")
    .select("id, voucher_no, type, voucher_date, amount, method, payee_name, description, status, reference")
    .gte("voucher_date", from)
    .lte("voucher_date", to)
    .order("voucher_date", { ascending: false })
    .order("voucher_no", { ascending: false })
    .limit(10000);
  if (company) q = q.eq("company_id", company);
  if (type) q = q.eq("type", type);
  const gm = ctx.profile.role === "gm";
  const [{ data }, { count: waiting }] = await Promise.all([
    q,
    gm ? supabase.from("payment_requests").select("id", { count: "exact", head: true }).in("status", ["submitted", "reviewed"]) : Promise.resolve({ count: 0 }),
  ]);
  const rows = (data ?? []).map((v) => ({
    id: v.id,
    no: v.voucher_no,
    type: v.type,
    date: v.voucher_date,
    payee: v.payee_name ?? "",
    description: v.description,
    method: t(PAY_METHODS[v.method] ?? v.method),
    reference: v.reference ?? "",
    amount: Number(v.amount),
    status: v.status,
  }));
  const live = rows.filter((r) => r.status === "issued");
  const paid = live.filter((r) => r.type === "payment").reduce((s, r) => s + r.amount, 0);
  const received = live.filter((r) => r.type === "receipt").reduce((s, r) => s + r.amount, 0);
  const qs = (x: string) => `/finance/vouchers?type=${x}&from=${from}&to=${to}${company ? `&company=${company}` : ""}`;

  return (
    <div>
      <PageHeader
        module="finance"
        icon="receipt"
        title={t("سندات الصرف والقبض")}
        subtitle={t("ترقيم تلقائي متسلسل، وكل سند مربوط بقيده المحاسبي ومستنداته")}
        actions={
          ctx.has("voucher.issue") && (
            <>
              <ButtonLink href="/finance/requests?tab=pay" variant="secondary" icon="send">{t("سند صرف من طلب معتمد")}</ButtonLink>
              {ctx.profile.role === "gm" && <ButtonLink href="/finance/vouchers/payment" icon="dn">{t("سند صرف جديد")}</ButtonLink>}
              <ButtonLink href="/finance/vouchers/receipt" icon="plus">{t("سند قبض جديد")}</ButtonLink>
            </>
          )
        }
      />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />
      {!!waiting && (
        <Link href="/finance/requests?tab=approve" className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">
          <span>{t("طلبات صرف بانتظار اعتمادك")}: <span className="num">{waiting}</span></span>
          <span className="text-brand">{t("عرض واعتماد")}</span>
        </Link>
      )}
      <div className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
        {[["", t("الكل")], ["payment", t("سندات الصرف")], ["receipt", t("سندات القبض")]].map(([k, l]) => (
          <Link key={k} href={qs(k)} className={`flex-1 rounded-xl px-4 py-2.5 text-center text-sm font-semibold ${type === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
            {l}
          </Link>
        ))}
      </div>
      <FinanceFilters t={t} companies={ctx.companies} company={company} mode="range" values={{ from, to }} extra={<input type="hidden" name="type" value={type} />} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="dn" label={t("إجمالي المصروف")} value={money(paid)} />
        <Kpi module="finance" icon="up" label={t("إجمالي المقبوض")} value={money(received)} />
        <Kpi module="finance" icon="receipt" label={t("عدد السندات")} value={`${live.length}`} />
      </div>
      <DataTable
        lang={lang}
        currency={t("د.ك")}
        exportName="vouchers"
        rows={rows}
        columns={[
          { key: "no", label: t("رقم السند"), href: "/finance/vouchers/{id}", type: "ltr" },
          { key: "type", label: t("النوع"), type: "badge", badges: { payment: { label: t("صرف"), tone: "red" }, receipt: { label: t("قبض"), tone: "green" } } },
          { key: "date", label: t("التاريخ"), type: "date" },
          { key: "payee", label: t("المستفيد / الدافع"), bold: true },
          { key: "description", label: t("البيان") },
          { key: "method", label: t("طريقة الدفع") },
          { key: "amount", label: t("المبلغ"), type: "money" },
          { key: "status", label: t("الحالة"), type: "badge", badges: { issued: { label: t("صادر"), tone: "blue" }, cancelled: { label: t("ملغى"), tone: "slate" } } },
        ]}
        filters={[{ key: "status", label: t("الحالة"), options: [{ value: "issued", label: t("صادر") }, { value: "cancelled", label: t("ملغى") }] }]}
      />
    </div>
  );
}
