import { peopleNames } from "@/lib/people";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { REQ_STATUS, PRIORITY, paysDirectly } from "@/lib/spend";
import { sp1 } from "@/lib/gl";
import { ButtonLink, Flash, Kpi, PageHeader } from "@/components/ui";
import { DataTable } from "@/components/DataTable";

export default async function RequestsPage({ searchParams }: PageProps<"/finance/requests">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const me = ctx.profile.id;
  const direct = paysDirectly(ctx); // pays without a review or an approval, own requests included
  const seesAll = ctx.has("pr.view_all") || ctx.has("pr.review") || ctx.has("pr.approve") || ctx.has("voucher.issue");
  if (!seesAll && !ctx.has("pr.create")) return <Flash error={t("لا تملك صلاحية لفتح تلك الصفحة.")} />;

  const { data } = await supabase
    .from("payment_requests")
    .select("id, req_no, request_date, description, amount, status, priority, requested_by, payee_type, payee_name, company_id, approvals_done, required_approvals, employees(full_name_ar, full_name_en), parties(name)")
    .order("created_at", { ascending: false })
    .limit(5000);
  const all = data ?? [];
  const ids = [...new Set(all.map((r) => r.requested_by).filter(Boolean))] as string[];
  const who = await peopleNames(supabase, ids);

  const tabs = [
    { key: "mine", label: t("طلباتي"), show: ctx.has("pr.create"), filter: (r: (typeof all)[number]) => r.requested_by === me },
    { key: "review", label: t("بانتظار مراجعتي"), show: !direct && ctx.has("pr.review"), filter: (r: (typeof all)[number]) => r.status === "submitted" && r.requested_by !== me },
    {
      key: "approve",
      label: t("بانتظار اعتمادي"),
      show: !direct && ctx.has("pr.approve"),
      filter: (r: (typeof all)[number]) => r.status === "reviewed" && r.requested_by !== me && r.approvals_done === 0,
    },
    { key: "pay", label: t("جاهزة للصرف"), show: ctx.has("voucher.issue"), filter: (r: (typeof all)[number]) => (direct ? ["submitted", "reviewed", "approved"].includes(r.status) : r.status === "approved" && r.requested_by !== me) },
    { key: "all", label: t("كل الطلبات"), show: seesAll, filter: () => true },
  ].filter((x) => x.show);
  const tab = tabs.find((x) => x.key === sp1(sp, "tab")) ?? tabs[0];
  const rows = all.filter(tab.filter).map((r) => {
    const emp = r.employees as unknown as { full_name_ar: string; full_name_en: string | null } | null;
    const party = r.parties as unknown as { name: string } | null;
    return {
      id: r.id,
      no: r.req_no ?? t("مسودة"),
      date: r.request_date,
      description: r.description,
      payee: emp ? (lang === "en" ? emp.full_name_en || emp.full_name_ar : emp.full_name_ar) : party?.name ?? r.payee_name ?? "",
      requester: who.get(r.requested_by) ?? "",
      amount: Number(r.amount),
      priority: r.priority,
      status: r.status,
    };
  });
  const count = (f: (r: (typeof all)[number]) => boolean) => all.filter(f).length;
  const sum = (f: (r: (typeof all)[number]) => boolean) => all.filter(f).reduce((s, r) => s + Number(r.amount), 0);
  const badges = Object.fromEntries(Object.entries(REQ_STATUS).map(([k, v]) => [k, direct && ["submitted", "reviewed", "approved"].includes(k) ? { label: t("جاهز للصرف"), tone: REQ_STATUS.approved.tone } : { label: t(v.label), tone: v.tone }]));

  return (
    <div>
      <PageHeader
        module="finance"
        icon="send"
        title={t("طلبات الصرف")}
        subtitle={direct ? t("افتح الطلب واصرفه على طول، من غير خطوة اعتماد") : t("تقديم الطلب ← مراجعة المالية ← الاعتماد ← سند الصرف ← الترحيل المحاسبي")}
        actions={ctx.has("pr.create") && <ButtonLink href="/finance/requests/new" icon="plus">{t("طلب صرف جديد")}</ButtonLink>}
      />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {direct ? (
          <Kpi module="finance" icon="wallet" label={t("جاهزة للصرف")} value={money(sum((r) => ["submitted", "reviewed", "approved"].includes(r.status)))} />
        ) : (
          <>
            <Kpi module="finance" icon="clock" label={t("بانتظار المراجعة")} value={count((r) => r.status === "submitted")} />
            <Kpi module="finance" icon="ok" label={t("بانتظار الاعتماد")} value={count((r) => r.status === "reviewed")} />
            <Kpi module="finance" icon="wallet" label={t("معتمدة بانتظار الصرف")} value={money(sum((r) => r.status === "approved"))} />
          </>
        )}
        <Kpi module="finance" icon="post" label={t("مصروفة")} value={money(sum((r) => r.status === "paid"))} />
      </div>
      <div className="mb-5 flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
        {tabs.map((x) => (
          <Link
            key={x.key}
            href={`/finance/requests?tab=${x.key}`}
            className={`flex-1 whitespace-nowrap rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition ${tab.key === x.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
          >
            {x.label} <span className="num ms-1 text-xs text-slate-400">{count(x.filter)}</span>
          </Link>
        ))}
      </div>
      <DataTable
        lang={lang}
        currency={t("د.ك")}
        exportName="spend-requests"
        rows={rows}
        columns={[
          { key: "no", label: t("رقم الطلب"), href: "/finance/requests/{id}", type: "ltr" },
          { key: "date", label: t("التاريخ"), type: "date" },
          { key: "description", label: t("البيان"), bold: true },
          { key: "payee", label: t("المستفيد") },
          { key: "requester", label: t("مقدم الطلب") },
          { key: "amount", label: t("المبلغ"), type: "money" },
          { key: "priority", label: t("الأولوية"), type: "badge", badges: { normal: { label: t(PRIORITY.normal), tone: "slate" }, urgent: { label: t(PRIORITY.urgent), tone: "red" } } },
          { key: "status", label: t("الحالة"), type: "badge", badges },
        ]}
        filters={[{ key: "status", label: t("الحالة"), options: Object.entries(REQ_STATUS).map(([value, v]) => ({ value, label: t(v.label) })) }]}
      />
    </div>
  );
}
