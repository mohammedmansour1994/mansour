import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, accountTotals, loadGl, monthBounds, sp1, todayIso } from "@/lib/gl";
import { accountLines } from "@/lib/account-lines";
import { ButtonLink, Card, Field, Flash, Kpi, PageHeader, btnCls, inputCls } from "@/components/ui";
import { AccountMovement } from "@/components/AccountMovement";
import { FinanceFilters } from "@/components/FinanceFilters";
import { Icon } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";
import { transferCash } from "../erp-actions";

/** Cash boxes and banks: balances now, what came in and went out, transfers, and the movement of each account. */
export default async function TreasuryPage({ searchParams }: PageProps<"/finance/treasury">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const mb = monthBounds();
  const from = sp1(sp, "from") || mb.from;
  const to = sp1(sp, "to") || todayIso();
  const [gl, now, period] = await Promise.all([
    loadGl(supabase),
    accountTotals(supabase, ctx.company?.id ?? null, null, todayIso()),
    accountTotals(supabase, ctx.company?.id ?? null, from, to),
  ]);
  const net = (id: string) => (now.get(id)?.debit ?? 0) - (now.get(id)?.credit ?? 0);
  const all = gl.all.filter((a) => a.is_cash && (a.is_active || net(a.id) !== 0));
  const live = all.filter((a) => a.is_active && a.is_postable);
  const picked = all.find((a) => a.id === sp1(sp, "account"));
  const shown = picked ? [picked] : all;
  const { opening, lines, cut } = await accountLines(supabase, ctx.company?.id, shown.map((a) => a.id), from, to);
  const sum = (k: "debit" | "credit") => all.reduce((s, a) => s + (period.get(a.id)?.[k] ?? 0), 0);
  const names = new Map(all.map((a) => [a.id, accLabel(a, lang)]));

  return (
    <div>
      <PageHeader
        module="finance"
        icon="bank"
        title={t("الخزينة والبنوك")}
        subtitle={t("رصيد كل صندوق وبنك دلوقتي، وكل اللي دخل وخرج")}
        actions={
          <>
            {ctx.has("voucher.issue") && <ButtonLink href="/finance/vouchers/receipt" variant="secondary" icon="dn">{t("سند قبض")}</ButtonLink>}
            {ctx.profile.role === "gm" && <ButtonLink href="/finance/vouchers/payment" variant="secondary" icon="up">{t("سند صرف")}</ButtonLink>}
          </>
        }
      />
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3 print:hidden">
        <Kpi module="finance" icon="wallet" label={t("إجمالي النقدية والبنوك")} value={money(all.reduce((s, a) => s + net(a.id), 0))} />
        <Kpi module="finance" icon="dn" label={t("داخل في الفترة")} value={money(sum("debit"))} />
        <Kpi module="finance" icon="up" label={t("خارج في الفترة")} value={money(sum("credit"))} />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        {all.map((a) => (
          <div key={a.id} className={`card p-4 ${picked?.id === a.id ? "ring-2 ring-brand" : ""}`}>
            <Link href={`/finance/treasury?account=${a.id}&from=${from}&to=${to}#move`} className="block">
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Icon name={a.code.startsWith("1110") ? "cash" : "bank"} className="h-4 w-4 text-slate-400" /> <bdi>{accLabel(a, lang)}</bdi></span>
              <span className={`num mt-1 block text-2xl font-extrabold ${net(a.id) < 0 ? "text-coral" : "text-slate-900"}`}>{money(net(a.id))}</span>
            </Link>
            {a.code.startsWith("112") && <Link href={`/finance/reconcile?account=${a.id}`} className="mt-1 inline-block py-1 text-xs font-bold text-brand hover:underline">{t("التسوية البنكية")}</Link>}
          </div>
        ))}
      </div>

      {ctx.has("voucher.issue") && ctx.can("finance", "create") && live.length > 1 && (
        <Card title={t("تحويل بين الحسابات")} subtitle={t("من الصندوق للبنك، أو من بنك لبنك. القيد يتسجل لوحده")} className="print:hidden">
          <form action={transferCash} className="grid grid-cols-2 gap-3 md:grid-cols-3 md:items-end">
            <Field label={t("من حساب") + " *"}>
              <select name="from" required defaultValue={live[0]?.id} className={inputCls}>{live.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}</select>
            </Field>
            <Field label={t("إلى حساب") + " *"}>
              <select name="to" required defaultValue={live[1]?.id} className={inputCls}>{live.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}</select>
            </Field>
            <Field label={t("المبلغ (د.ك)") + " *"}><input name="amount" required inputMode="decimal" placeholder="0.000" className={`${inputCls} num font-semibold`} /></Field>
            <Field label={t("التاريخ") + " *"}><input type="date" name="date" required defaultValue={todayIso()} className={inputCls} /></Field>
            <Field label={t("رقم الشيك أو التحويل")}><input name="reference" dir="ltr" className={inputCls} /></Field>
            <SubmitButton className={`${btnCls} h-11 justify-center`}>{t("تحويل")}</SubmitButton>
          </form>
        </Card>
      )}

      <h2 id="move" className="mb-3 scroll-mt-24 text-lg font-bold text-slate-900">{t("حركة")} <bdi>{picked ? accLabel(picked, lang) : t("كل الصناديق والبنوك")}</bdi> <span className="text-sm font-normal text-slate-500">{date(from)} — {date(to)}</span></h2>
      <div className="print:hidden">
        <FinanceFilters
          t={t} companies={[]} company={null} mode="range" values={{ from, to }}
          extra={
            <select name="account" defaultValue={picked?.id ?? ""} aria-label={t("الحساب")} className="h-10 max-w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand">
              <option value="">{t("كل الصناديق والبنوك")}</option>
              {all.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}
            </select>
          }
        />
      </div>
      {cut && <p className="mb-3 text-sm text-amber-800">{t("الحركات كثيرة، والظاهر جزء منها فقط. اختر فترة أقصر.")}</p>}
      <AccountMovement name="cash-movement" type="asset" cash opening={opening} lines={lines} from={from} accounts={picked ? undefined : names} />
    </div>
  );
}
