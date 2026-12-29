import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { STATUS_BADGES, accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { NOTE_KINDS, partyAging, type ContractItem, type OpenInvoice } from "@/lib/invoices";
import { PARTY_KINDS } from "@/lib/spend";
import { Badge, ButtonLink, Card, Dl, Flash, Kpi, PageHeader, btnCls } from "@/components/ui";
import { AdvanceCredits } from "@/components/AdvanceCredits";
import { ContractItems } from "@/components/ContractItems";
import { Reminder } from "@/components/Reminder";
import { NoteForm } from "@/components/NoteForm";
import { OpenInvoices } from "@/components/OpenInvoices";
import { PartyFields, type Party } from "@/components/PartyFields";
import { RecordHistory } from "@/components/RecordHistory";
import { SubmitButton } from "@/components/SubmitButton";
import { saveParty } from "../../spend-actions";

/** One customer's or supplier's file: details, balance, open invoices, notes and the latest vouchers. */
export default async function PartyPage({ params, searchParams }: PageProps<"/finance/parties/[id]">) {
  const ctx = await requirePerm("finance", "view");
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase.from("parties").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const p = data as Party;
  const contract = (data.contract_items ?? []) as ContractItem[];
  const today = todayIso();
  const [gl, ar, ap, { data: openAr }, { data: openAp }, { data: notes }, { data: vouchers }, { data: invoices }] = await Promise.all([
    loadGl(supabase),
    partyAging(supabase, ctx.company?.id, "sales", today),
    partyAging(supabase, ctx.company?.id, "purchase", today),
    supabase.rpc("invoice_open", { p_company: ctx.company?.id, p_direction: "sales", p_party: id }).limit(200),
    supabase.rpc("invoice_open", { p_company: ctx.company?.id, p_direction: "purchase", p_party: id }).limit(200),
    supabase.from("invoice_notes").select("id, serial, kind, direction, note_date, amount, reason, status, invoice_id, journal_entries(status)").eq("party_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("vouchers").select("id, voucher_no, type, voucher_date, amount, status").eq("party_id", id).order("voucher_date", { ascending: false }).limit(10),
    supabase.from("invoices").select("id, serial, reference, direction, invoice_date, amount, status").eq("party_id", id).order("invoice_date", { ascending: false }).limit(10),
  ]);
  const mine = ar.find((x) => x.party_id === id);
  const theirs = ap.find((x) => x.party_id === id);
  const owes = Number(mine?.ledger ?? 0), owed = Number(theirs?.ledger ?? 0);
  const limit = p.credit_limit == null ? null : Number(p.credit_limit);
  const main = p.kind === "customer" || p.kind === "platform" ? "sales" : "purchase";
  const sides = (["sales", "purchase"] as const).filter((d) => d === main || (d === "sales" ? openAr?.length : openAp?.length));
  const items = (type: "revenue" | "expense") => gl.postable.filter((a) => a.type === type).map((a) => ({ value: a.id, label: accLabel(a, lang) }));
  const late = Number(mine?.late_count ?? 0) + Number(theirs?.late_count ?? 0);

  const name = lang === "en" ? p.name_en || p.name : p.name;
  // the reminder lists what is late; when nothing is, all that is open
  const open = (openAr ?? []) as OpenInvoice[];
  const overdue = open.filter((i) => (i.due_date ?? i.invoice_date) < today);
  const remind = overdue.length ? overdue : open;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        module="finance"
        icon={main === "sales" ? "receivable" : "payable"}
        title={name}
        subtitle={[t(PARTY_KINDS[p.kind] ?? p.kind), p.phone].filter(Boolean).join(" · ")}
        actions={
          <>
            {ctx.has("ledger.view") && <ButtonLink href={`/finance/ledgers/party/${id}`} variant="secondary" icon="wallet">{t("كشف الحساب")}</ButtonLink>}
            {ctx.can("finance", "create") && <ButtonLink href={`/finance/invoices/new?dir=${main}&party=${id}`} icon="plus">{t("فاتورة جديدة")}</ButtonLink>}
          </>
        }
      />
      <Flash ok={sp.ok ? t("تم الحفظ") : undefined} error={sp1(sp, "error") || undefined} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {(main === "sales" || owes !== 0) && <Kpi module="finance" icon="up" label={t("لنا عنده")} value={money(owes)} />}
        {(main === "purchase" || owed !== 0) && <Kpi module="finance" icon="dn" label={t("له عندنا")} value={money(owed)} />}
        <Kpi module="finance" icon="clock" label={t("فواتير متأخرة")} value={late} negative={late > 0} />
        {main === "sales" && (
          <Kpi module="finance" icon="budget" label={limit == null ? t("حد الائتمان") : t("المتبقي من حد الائتمان")} value={limit == null ? t("بدون حد") : money(limit - owes)} negative={limit != null && owes > limit} />
        )}
      </div>

      {sides.map((d) => (
        <div key={d}>
          <Card title={d === "sales" ? t("فواتير لم تُحصّل") : t("فواتير لم تُدفع")}>
            <OpenInvoices rows={((d === "sales" ? openAr : openAp) ?? []) as OpenInvoice[]} sales={d === "sales"} />
            {d === "sales" && <div className="mt-4"><Reminder name={name} phone={p.phone} email={p.email} company={ctx.company ? (lang === "en" ? ctx.company.name_en || ctx.company.name : ctx.company.name) : ""} invoices={remind} /></div>}
          </Card>
          <AdvanceCredits party={id} sales={d === "sales"} invoices={((d === "sales" ? openAr : openAp) ?? []) as OpenInvoice[]} back={`/finance/parties/${id}`} />
        </div>
      ))}

      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Card title={t("آخر الفواتير")} actions={<Link href={`/finance/invoices?party=${id}`} className="text-sm font-medium text-brand hover:underline">{t("عرض الكل")}</Link>}>
          <ul className="divide-y divide-slate-100 text-sm">
            {(invoices ?? []).map((i) => (
              <li key={i.id}>
                <Link href={`/finance/invoices/${i.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50">
                  <span className="min-w-0 truncate"><bdi className="num font-semibold text-brand">{i.reference || i.serial}</bdi> <span className="text-slate-500">{date(i.invoice_date)}</span></span>
                  {i.status === "cancelled" ? <Badge>{t("ملغاة")}</Badge> : <span className="num font-semibold">{money(i.amount)}</span>}
                </Link>
              </li>
            ))}
            {!invoices?.length && <li className="py-4 text-center text-slate-500">{t("لا توجد بيانات بعد.")}</li>}
          </ul>
        </Card>
        <Card title={t("آخر السندات")}>
          <ul className="divide-y divide-slate-100 text-sm">
            {(vouchers ?? []).map((v) => (
              <li key={v.id}>
                <Link href={`/finance/vouchers/${v.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-slate-50">
                  <span className="min-w-0 truncate">{v.type === "receipt" ? t("سند قبض") : t("سند صرف")} <bdi className="num font-semibold text-brand">{v.voucher_no}</bdi> <span className="text-slate-500">{date(v.voucher_date)}</span></span>
                  {v.status === "cancelled" ? <Badge>{t("ملغى")}</Badge> : <span className="num font-semibold">{money(v.amount)}</span>}
                </Link>
              </li>
            ))}
            {!vouchers?.length && <li className="py-4 text-center text-slate-500">{t("لا توجد بيانات بعد.")}</li>}
          </ul>
        </Card>
      </div>

      <Card title={t("إشعارات الخصم والإضافة")} subtitle={t("لو الإشعار على فاتورة معينة، اعمله من صفحة الفاتورة نفسها")}>
        <ul className="divide-y divide-slate-100 text-sm">
          {(notes ?? []).map((n) => {
            const st = (n.journal_entries as unknown as { status: string } | null)?.status ?? "draft";
            const text = <><b>{t(NOTE_KINDS[n.kind])}</b> <bdi className="num text-slate-500">{n.serial}</bdi> · {date(n.note_date)} · {n.reason}</>;
            return (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                {n.invoice_id ? <Link href={`/finance/invoices/${n.invoice_id}`} className="hover:underline">{text}</Link> : <span>{text}</span>}
                <span className="flex items-center gap-2">
                  {n.status === "cancelled" ? <Badge>{t("ملغى")}</Badge> : st !== "posted" && <Badge tone={STATUS_BADGES[st].tone}>{t(STATUS_BADGES[st].label)}</Badge>}
                  <span className={`num font-semibold ${n.status === "cancelled" ? "text-slate-400 line-through" : ""}`}>{n.kind === "add" ? "+" : "−"} {money(n.amount)}</span>
                </span>
              </li>
            );
          })}
        </ul>
        {ctx.can("finance", "create") && <NoteForm party={{ id, direction: main }} accounts={items(main === "sales" ? "revenue" : "expense")} />}
      </Card>

      {(ctx.has("coa.manage") || contract.length > 0) && (
        <Card title={t("بنود العقد وأسعارها")} subtitle={t("اكتبها مرة واحدة، وكل فاتورة جديدة تنزل بيها لوحدها")}>
          {ctx.has("coa.manage") ? (
            <ContractItems
              key={JSON.stringify(contract)}
              id={id}
              items={contract}
              L={{ item: t("البند"), price: t("السعر (د.ك)"), qty: t("الكمية كل شهر"), qtyHint: t("فاضية لو بتتغير"), add: t("إضافة بند"), remove: t("حذف"), save: t("حفظ الأسعار"), saving: t("جارٍ الحفظ…") }}
            />
          ) : (
            <Dl rows={contract.map((c) => [c.d, <span key={c.d} className="num">{money(c.p)}{c.q != null && ` × ${c.q}`}</span>])} />
          )}
        </Card>
      )}

      <Card title={t("بيانات الملف")}>
        <Dl
          rows={([
            [t("الشخص المسؤول"), p.contact_name], [t("الهاتف"), p.phone], [t("البريد الإلكتروني"), p.email], [t("العنوان"), p.address], [t("الرقم المدني"), p.civil_id],
            [t("الرقم الضريبي"), p.tax_number], [t("السجل التجاري"), p.cr_number], [t("رقم الآيبان"), p.iban],
            [t("مدة السداد"), p.payment_days == null ? null : `${p.payment_days} ${t("يوم")}`], [t("ملاحظات"), p.notes],
          ] as [string, string | null][]).filter(([, v]) => v).map(([k, v]) => [k, <bdi key={k}>{v}</bdi>])}
        />
        {ctx.has("coa.manage") && (
          <details className="mt-3" open={!p.phone && !p.address}>
            <summary className="w-fit cursor-pointer list-none rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand-50 [&::-webkit-details-marker]:hidden">{t("تعديل البيانات")}</summary>
            <form action={saveParty} className="mt-4">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="back" value="party" />
              <PartyFields p={p} companies={ctx.companies} />
              <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="is_active" value="1" defaultChecked={p.is_active} className="h-4 w-4" /> {t("مفعّل (يظهر في القوائم)")}
              </label>
              <div className="mt-4 flex justify-end"><SubmitButton className={btnCls}>{t("حفظ البيانات")}</SubmitButton></div>
            </form>
          </details>
        )}
      </Card>
      <RecordHistory id={id} />
    </div>
  );
}
