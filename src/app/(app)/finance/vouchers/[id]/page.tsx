import { cardLabel, getCards } from "@/lib/cards";
import { peopleNames } from "@/lib/people";
import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, sp1 } from "@/lib/gl";
import { METHOD_LABELS } from "@/lib/spend";
import { Badge, ButtonLink, Card, Flash, btnDangerCls, inputCls } from "@/components/ui";
import { Attachments } from "@/components/Attachments";
import { PrintButton } from "@/components/PrintButton";
import { BrandMark } from "@/components/BrandMark";
import { canEditVoucher } from "@/lib/entry-edit";
import { cancelVoucher } from "../../spend-actions";

export default async function VoucherPage({ params, searchParams }: PageProps<"/finance/vouchers/[id]">) {
  const ctx = await getCtx();
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang, money, date, locale } = await getI18n();
  const supabase = await createClient();
  const { data: v } = await supabase.from("vouchers").select("*").eq("id", id).maybeSingle();
  if (!v) return <RecordElsewhere table="vouchers" id={id} back={`/finance/vouchers/${id}`} />;
  const [cards, { data: paidBy }, gl, { data: req }, { data: entry }, { data: inv }] = await Promise.all([
    getCards(),
    v.method === "card" && v.entry_id ? supabase.from("journal_lines").select("card_id").eq("entry_id", v.entry_id).not("card_id", "is", null).limit(1) : Promise.resolve({ data: null }),
    loadGl(supabase),
    v.request_id ? supabase.from("payment_requests").select("id, req_no, requested_by, reviewed_by, approved_by, final_approved_by, submitted_at, reviewed_at, approved_at, final_approved_at").eq("id", v.request_id).maybeSingle() : Promise.resolve({ data: null }),
    v.entry_id ? supabase.from("journal_entries").select("id, entry_no").eq("id", v.entry_id).maybeSingle() : Promise.resolve({ data: null }),
    v.invoice_id ? supabase.from("invoices").select("id, serial, reference").eq("id", v.invoice_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const ids = [v.issued_by, v.cancelled_by, req?.requested_by, req?.reviewed_by, req?.approved_by, req?.final_approved_by].filter(Boolean) as string[];
  const names = await peopleNames(supabase, ids);
  const who = (u: string | null | undefined) => (u && names.get(u)) || "";
  const dt = (s: string | null | undefined) => (s ? new Date(s).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" }) : "");
  const company = ctx.companies.find((c) => c.id === v.company_id);
  const card = cards.find((c) => c.id === paidBy?.[0]?.card_id);
  const pay = v.type === "payment";
  const cancelled = v.status === "cancelled";
  const signatures = pay && !req
    ? [
        [t("أصدر السند"), who(v.issued_by), dt(v.issued_at)],
        [t("أمين الصندوق"), "", ""],
        [t("توقيع المستلم"), "", ""],
      ]
    : pay
    ? [
        [t("مقدم الطلب"), who(req?.requested_by), dt(req?.submitted_at)],
        [t("المراجع المالي"), who(req?.reviewed_by), dt(req?.reviewed_at)],
        [t("المعتمد"), who(req?.final_approved_by) || who(req?.approved_by), dt(req?.final_approved_at ?? req?.approved_at)],
        [t("أصدر السند"), who(v.issued_by), dt(v.issued_at)],
        [t("توقيع المستلم"), "", ""],
      ]
    : [
        [t("أصدر السند"), who(v.issued_by), dt(v.issued_at)],
        [t("توقيع الدافع"), "", ""],
        [t("أمين الصندوق"), "", ""],
      ];

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/finance/vouchers" className="text-sm font-medium text-brand hover:underline">← {t("سندات الصرف والقبض")}</Link>
        <div className="flex gap-2">
          {canEditVoucher(ctx, v) && <ButtonLink href={`/finance/vouchers/${v.id}/edit`} variant="secondary" icon="journal">{t("تعديل")}</ButtonLink>}
          <PrintButton label={t("طباعة / PDF")} />
        </div>
      </div>
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />

      <article className={`card rise relative overflow-hidden p-6 md:p-10 ${cancelled ? "opacity-80" : ""}`}>
        <div className={`absolute inset-x-0 top-0 h-1.5 ${pay ? "bg-coral" : "bg-brand"}`} />
        {cancelled && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="-rotate-12 rounded-2xl border-4 border-rose-500/60 px-8 py-3 text-5xl font-black text-rose-500/60">{t("ملغى")}</span>
          </div>
        )}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
          {/* on paper the page letterhead already carries the company's logo and name */}
          <div className="flex items-center gap-3 print:hidden">
            <BrandMark companyId={v.company_id} />
            <div>
              <div className="text-lg font-bold text-slate-900">{company ? (lang === "en" ? company.name_en || company.name : company.name) : ""}</div>
            </div>
          </div>
          <div className="text-end print:flex print:w-full print:items-baseline print:justify-between">
            <div className={`text-2xl font-bold ${pay ? "text-coral" : "text-brand"}`}>{pay ? t("سند صرف") : t("سند قبض")}</div>
            <div className="num mt-1 text-lg font-semibold text-slate-800" dir="ltr">{v.voucher_no}</div>
            <div className="text-sm text-slate-500">{date(v.voucher_date)}</div>
          </div>
        </header>

        <div className="my-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-50 p-5">
          <div>
            <div className="text-sm text-slate-500">{pay ? t("صُرف إلى") : t("استُلم من")}</div>
            <div className="text-xl font-bold text-slate-900">{v.payee_name ?? "—"}</div>
          </div>
          <div className="text-end">
            <div className="text-sm text-slate-500">{t("المبلغ")}</div>
            <div className="num text-3xl font-bold text-slate-900">{money(v.amount)}</div>
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          {[
            [t("وذلك عن"), v.description],
            [t("طريقة الدفع"), t(METHOD_LABELS[v.method] ?? v.method) + (v.reference ? ` · ${v.reference}` : "")],
            card ? [t("من بطاقة"), cardLabel(card)] : [pay ? t("من حساب") : t("إلى حساب"), `${gl.byId.get(v.cash_account_id)?.code} · ${accLabel(gl.byId.get(v.cash_account_id), lang)}`],
            [t("الحساب المقابل"), `${gl.byId.get(v.counter_account_id)?.code} · ${accLabel(gl.byId.get(v.counter_account_id), lang)}`],
            ...(req ? [[t("طلب الصرف"), req.req_no]] : []),
            ...(inv ? [[t("الفاتورة"), inv.reference || inv.serial]] : []),
            ...(entry ? [[t("القيد المحاسبي"), `#${entry.entry_no}`]] : []),
          ].map(([k, val]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-dashed border-slate-200 pb-2">
              <dt className="text-slate-500">{k}</dt>
              <dd className="text-end font-medium text-slate-800">
                {k === t("طلب الصرف") && req ? <Link href={`/finance/requests/${req.id}`} className="text-brand hover:underline">{val}</Link>
                  : k === t("الفاتورة") && inv ? <Link href={`/finance/invoices/${inv.id}`} className="text-brand hover:underline">{val}</Link>
                  : k === t("القيد المحاسبي") && entry ? <Link href={`/finance/journal/${entry.id}`} className="text-brand hover:underline">{val}</Link>
                  : val}
              </dd>
            </div>
          ))}
        </dl>

        <div className={`mt-10 grid gap-4 ${pay && req ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-3"}`}>
          {signatures.map(([role, name, when]) => (
            <div key={role} className="text-center">
              <div className="flex h-14 items-end justify-center border-b border-slate-300 pb-1 text-sm font-medium text-slate-800">{name}</div>
              <div className="mt-1.5 text-xs font-semibold text-slate-500">{role}</div>
              <div className="num text-[11px] text-slate-400">{when}</div>
            </div>
          ))}
        </div>
        {cancelled && (
          <p className="mt-8 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
            {t("أُلغي بواسطة")} {who(v.cancelled_by)} · {dt(v.cancelled_at)} — {v.cancel_reason}
          </p>
        )}
      </article>

      <div className="mt-6 print:hidden">
        <Attachments
          entityType="voucher"
          entityIds={[{ type: "voucher", id: v.id }, ...(v.request_id ? [{ type: "payment_request", id: v.request_id }] : [])]}
          companyId={v.company_id}
          back={`/finance/vouchers/${v.id}`}
          canAdd={ctx.has("voucher.issue")}
        />
        {!cancelled && ctx.has("voucher.cancel") && (
          <Card title={t("إلغاء السند")} subtitle={t("لا يُحذف السند. يُلغى بقيد عكسي ويبقى ظاهراً في السجل.")}>
            <form action={cancelVoucher} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={v.id} />
              <input name="reason" required placeholder={t("سبب الإلغاء")} className={`${inputCls} max-w-md flex-1`} />
              <button className={btnDangerCls}>{t("إلغاء السند")}</button>
            </form>
          </Card>
        )}
        <div className="text-xs text-slate-400">
          <Badge tone={cancelled ? "slate" : "blue"}>{cancelled ? t("ملغى") : t("صادر ومُرحَّل")}</Badge>
        </div>
      </div>
    </div>
  );
}
