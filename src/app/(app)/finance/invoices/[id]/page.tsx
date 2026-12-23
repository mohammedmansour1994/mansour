import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { STATUS_BADGES, accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { DIRECTIONS, NOTE_KINDS, proofLabels, scanLabels, payments, settlement, type Allocation, type InvoiceLine, type NoteRow } from "@/lib/invoices";
import { PaySource } from "@/components/PaySource";
import { PAY_METHODS, paysDirectly } from "@/lib/spend";
import { signedUrls } from "@/lib/storage";
import { Badge, ButtonLink, Card, Field, Flash, btnCls, btnDangerCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { BrandMark } from "@/components/BrandMark";
import { Icon } from "@/components/Icon";
import { PrintButton } from "@/components/PrintButton";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { ScanUpload } from "@/components/ScanUpload";
import { SubmitButton } from "@/components/SubmitButton";
import { AdvanceCredits } from "@/components/AdvanceCredits";
import { Reminder, SendInvoice } from "@/components/Reminder";
import { NoteForm } from "@/components/NoteForm";
import { RecordHistory } from "@/components/RecordHistory";
import { addScans, approveEntry, cancelInvoice, cancelNote, removeAdvance, settleInvoice } from "../actions";

export default async function InvoicePage({ params, searchParams }: PageProps<"/finance/invoices/[id]">) {
  const ctx = await requirePerm("finance", "view");
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const { data: v } = await supabase.from("invoices").select("*, parties(id, name, name_en, phone, cr_number, address, tax_number, email), cost_centers(name_ar, name_en)").eq("id", id).maybeSingle();
  if (!v) return <RecordElsewhere table="invoices" id={id} back={`/finance/invoices/${id}`} />;
  const [gl, { data: files }, { data: vouchers }, { data: entry }, { data: noteRows }, { data: usedRows }] = await Promise.all([
    loadGl(supabase),
    supabase.from("attachments").select("id, file_path, file_name, mime_type").eq("entity_type", "invoice").eq("entity_id", id).order("uploaded_at"),
    supabase.from("vouchers").select("id, voucher_no, voucher_date, amount, status").eq("invoice_id", id).order("issued_at"),
    v.entry_id ? supabase.from("journal_entries").select("id, entry_no, status, created_by").eq("id", v.entry_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("invoice_notes").select("id, serial, kind, note_date, amount, reason, status, entry_id, journal_entries(status)").eq("invoice_id", id).order("created_at"),
    supabase.from("voucher_allocations").select("id, amount, vouchers(id, voucher_no, voucher_date, status)").eq("invoice_id", id).order("created_at"),
  ]);
  const used = (usedRows ?? []) as unknown as (Allocation & { id: string; vouchers: { id: string; voucher_no: string; voucher_date: string; status: string } })[];
  const notes = (noteRows ?? []) as unknown as (NoteRow & { id: string; serial: string; note_date: string; reason: string; entry_id: string | null })[];
  const { data: proofs } = vouchers?.length
    ? await supabase.from("attachments").select("id, entity_id, file_path, file_name, mime_type").eq("entity_type", "voucher").in("entity_id", vouchers.map((x) => x.id)).order("uploaded_at")
    : { data: [] };
  const urls = await signedUrls(supabase, [...(files ?? []), ...(proofs ?? [])].map((f) => f.file_path));
  const p = v.parties as { id: string; name: string; name_en: string | null; phone: string | null; cr_number: string | null; address: string | null; tax_number: string | null; email: string | null };
  const cc = v.cost_centers as { name_ar: string; name_en: string | null } | null;
  const sales = v.direction === "sales";
  const cancelled = v.status === "cancelled";
  const lines = (v.lines ?? []) as InvoiceLine[];
  const { paid, adjust, left } = settlement(v.amount, payments(vouchers, used), notes);
  const company = ctx.company;
  const [y, m] = v.period.split("-").map(Number);
  const periodName = new Date(y, m - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
  const posted = entry?.status === "posted";
  const canSettle = posted && !cancelled && left > 0 && (sales ? ctx.has("voucher.issue") : paysDirectly(ctx));
  const waiting = !cancelled && ["submitted", "approved"].includes(entry?.status ?? "");
  const canApprove = ctx.profile.role === "gm" || ctx.has("je.approve");
  const canCancel = ctx.has("voucher.cancel");
  const cash = gl.postable.filter((a) => a.is_cash);
  const partyName = lang === "en" ? p.name_en || p.name : p.name;
  const companyName = company ? (lang === "en" ? company.name_en || company.name : company.name) : "";
  const late = !!v.due_date && v.due_date < todayIso();

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/finance/invoices?year=${y}&month=${m}`} className="text-sm font-medium text-brand hover:underline">← {t("فواتير")} {periodName}</Link>
        <div className="flex gap-2">
          {!cancelled && ctx.can("finance", "edit") && <ButtonLink href={`/finance/invoices/${v.id}/edit`} variant="secondary" icon="journal">{t("تعديل")}</ButtonLink>}
          <PrintButton label={t("طباعة / PDF")} />
        </div>
      </div>
      <div className="print:hidden">
        <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />
      </div>

      {waiting && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 print:hidden">
          <span>{t("الفاتورة بانتظار الاعتماد. أول ما تتعتمد ينزل قيدها في الحسابات لوحده.")}</span>
          {canApprove && (ctx.profile.role === "gm" || entry?.created_by !== ctx.profile.id) && (
            <form action={approveEntry}>
              <input type="hidden" name="entry" value={v.entry_id} />
              <input type="hidden" name="invoice" value={v.id} />
              <SubmitButton className={btnCls}>{t("اعتماد الفاتورة")}</SubmitButton>
            </form>
          )}
        </div>
      )}
      <article className="card rise relative mb-6 overflow-hidden p-6 md:p-10">
        <div className={`absolute inset-x-0 top-0 h-1.5 ${sales ? "bg-brand" : "bg-coral"}`} />
        {cancelled && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="-rotate-12 rounded-2xl border-4 border-rose-500/60 px-8 py-3 text-5xl font-black text-rose-500/60">{t("ملغاة")}</span>
          </div>
        )}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
          {/* on paper the page letterhead already carries the company's logo and name */}
          <div className="flex items-center gap-3 print:hidden">
            <BrandMark companyId={v.company_id} />
            <div className="text-lg font-bold text-slate-900">{company ? (lang === "en" ? company.name_en || company.name : company.name) : ""}</div>
          </div>
          <div className="text-end print:flex print:w-full print:items-baseline print:justify-between">
            <div className={`text-2xl font-bold ${sales ? "text-brand" : "text-coral"}`}>{sales ? t("فاتورة") : t("فاتورة مورد")}</div>
            <div className="num mt-1 text-lg font-semibold text-slate-800" dir="ltr">{sales ? v.serial : v.reference || v.serial}</div>
            <div className="text-sm text-slate-500">{date(v.invoice_date)}</div>
          </div>
        </header>

        <div className="my-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-50 p-5">
          <div>
            <div className="text-sm text-slate-500">{sales ? t("إلى") : t("من")}</div>
            <Link href={`/finance/parties/${p.id}`} className="text-xl font-bold text-slate-900 hover:underline">{lang === "en" ? p.name_en || p.name : p.name}</Link>
            <div className="num text-xs text-slate-500">{[p.address, p.cr_number, p.tax_number && `${t("الرقم الضريبي")} ${p.tax_number}`, p.phone].filter(Boolean).join(" · ")}</div>
          </div>
          <div className="text-end">
            <div className="text-sm text-slate-500">{t("المبلغ")}</div>
            <div className="num text-3xl font-bold text-slate-900">{money(v.amount)}</div>
          </div>
        </div>

        {lines.length > 0 && (
          <div className="mb-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="px-2 py-2 text-start">{t("البند")}</th>
                  <th className="px-2 py-2 text-end">{t("الكمية")}</th>
                  <th className="px-2 py-2 text-end">{t("السعر")}</th>
                  <th className="px-2 py-2 text-end">{t("الإجمالي")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td className="px-2 py-2.5 text-slate-800">{l.d}</td>
                    <td className="num px-2 py-2.5 text-end">{l.q}</td>
                    <td className="num px-2 py-2.5 text-end">{money(l.p)}</td>
                    <td className="num px-2 py-2.5 text-end font-semibold">{money(Math.round(l.q * l.p * 1000) / 1000)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          {([
            [t("شهر الفاتورة"), periodName],
            ...(v.description ? [[t("البيان"), v.description]] : []),
            ...(v.due_date ? [[t("تاريخ الاستحقاق"), date(v.due_date)]] : []),
            ...(cc ? [[t("مركز التكلفة"), lang === "en" ? cc.name_en || cc.name_ar : cc.name_ar]] : []),
            ...(sales && v.reference ? [[t("المرجع"), v.reference]] : []),
            ...(Number(v.discount) || Number(v.tax_amount) ? [[t("المبلغ قبل الخصم والضريبة"), money(v.subtotal)]] : []),
            ...(Number(v.discount) ? [[t("الخصم"), money(v.discount)]] : []),
            ...(Number(v.tax_amount) ? [[`${t("الضريبة")} ${Number(v.tax_rate)}%`, money(v.tax_amount)]] : []),
            ...(adjust ? [[t("إشعارات الخصم والإضافة"), money(adjust)]] : []),
            ...(entry && !cancelled ? [[sales ? t("المحصّل") : t("المدفوع"), money(paid)], [t("المتبقي"), money(left)]] : []),
          ] as [string, string][]).map(([k, val]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-dashed border-slate-200 pb-2">
              <dt className="text-slate-500">{k}</dt>
              <dd className="text-end font-medium text-slate-800">{val}</dd>
            </div>
          ))}
        </dl>
        {cancelled && <p className="mt-6 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{t("سبب الإلغاء")}: {v.cancel_reason}</p>}
      </article>

      <div className="print:hidden">
        {sales && !cancelled && (
          <Card title={t("إرسال الفاتورة للعميل")} subtitle={t("التفاصيل بتتكتب جاهزة وأنت تضغط إرسال. ولو عايز تبعتها ملف، احفظها PDF من زر الطباعة")}>
            <SendInvoice name={partyName} phone={p.phone} email={p.email} company={companyName} invoice={{ ...v, lines }} left={entry ? left : Number(v.amount)} />
          </Card>
        )}

        {((vouchers ?? []).length > 0 || used.length > 0 || canSettle) && (
          <Card title={sales ? t("التحصيل") : t("السداد")} subtitle={sales ? t("لما الفلوس توصل، أكّد التحصيل وأرفق صورة التحويل. القيد يتسجل لوحده") : t("لما تدفع، أكّد الدفع وأرفق صورة التحويل. القيد يتسجل لوحده")}>
            {(vouchers ?? []).map((x) => (
              <div key={x.id} className="mb-2 rounded-xl border border-slate-200 p-3 text-sm">
              <Link href={`/finance/vouchers/${x.id}`} className="flex items-center justify-between gap-3 hover:underline">
                <span className="num font-semibold text-brand" dir="ltr">{x.voucher_no}</span>
                <span className="text-slate-500">{date(x.voucher_date)}</span>
                {x.status === "cancelled" ? <Badge tone="slate">{t("ملغى")}</Badge> : <span className="num font-bold text-slate-900">{money(x.amount)}</span>}
              </Link>
              {(proofs ?? []).some((f) => f.entity_id === x.id) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {proofs!.filter((f) => f.entity_id === x.id).map((f) => (
                    <a key={f.id} href={urls.get(f.file_path)} target="_blank" rel="noreferrer" aria-label={`${t("صورة التحويل")} ${f.file_name ?? ""}`} className="grid h-20 w-20 place-items-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      {f.mime_type?.startsWith("image/") && urls.get(f.file_path) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={urls.get(f.file_path)} alt="" className="h-full w-full object-cover" />
                      ) : <Icon name="documents" className="h-8 w-8 text-rose-600" />}
                    </a>
                  ))}
                </div>
              )}
              </div>
            ))}
            {used.map((x) => (
              <div key={x.id} className="mb-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-sm">
                <span>{t("من دفعة مقدمة")} <Link href={`/finance/vouchers/${x.vouchers.id}`} className="num font-semibold text-brand hover:underline"><bdi>{x.vouchers.voucher_no}</bdi></Link> · {date(x.vouchers.voucher_date)}</span>
                <span className="flex items-center gap-3">
                  {x.vouchers.status === "cancelled" ? <Badge tone="slate">{t("ملغى")}</Badge> : <span className="num font-bold text-slate-900">{money(x.amount)}</span>}
                  {ctx.has("voucher.issue") && (
                    <form action={removeAdvance}>
                      <input type="hidden" name="id" value={x.id} />
                      <input type="hidden" name="back" value={`/finance/invoices/${v.id}`} />
                      <SubmitButton className={btnDangerCls}>{t("تراجع")}</SubmitButton>
                    </form>
                  )}
                </span>
              </div>
            ))}
            {canSettle && sales && late && (
              <div className="mt-3"><Reminder name={partyName} phone={p.phone} email={p.email} company={companyName} invoices={[{ ...v, left_amount: left }]} /></div>
            )}
            {canSettle && (
              <form action={settleInvoice} className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                <input type="hidden" name="id" value={v.id} />
                <Field label={t("المبلغ (د.ك)") + " *"}><input name="amount" required inputMode="decimal" defaultValue={left} className={`${inputCls} num font-semibold`} /></Field>
                <Field label={t("التاريخ") + " *"}><input type="date" name="voucher_date" required defaultValue={todayIso()} className={inputCls} /></Field>
                <Field label={t("طريقة الدفع")}>
                  <select name="method" className={inputCls}>{Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select>
                </Field>
                <Field label={(sales ? t("إلى حساب") : t("من حساب")) + " *"}>
                  {sales ? (
                    <select name="cash_account_id" required className={inputCls}>{cash.map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}</select>
                  ) : (
                    <PaySource name="cash_account_id" accounts={cash} />
                  )}
                </Field>
                <Field label={t("رقم الشيك أو التحويل")}><input name="reference" className={inputCls} /></Field>
                {ctx.can("finance", "create") && <div className="col-span-2 md:col-span-3"><ScanUpload small labels={proofLabels(t)} /></div>}
                <SubmitButton className={`${btnCls} col-span-2 h-12 w-full justify-center md:col-span-3`}>{sales ? t("تأكيد التحصيل") : t("تأكيد الدفع")}</SubmitButton>
              </form>
            )}
          </Card>
        )}

        <Card title={t("صورة الفاتورة")}>
          {(files ?? []).length > 0 && (
            <ul className="mb-4 grid gap-4">
              {files!.map((f) => {
                const href = urls.get(f.file_path);
                return (
                  <li key={f.id}>
                    <a href={href} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                      {f.mime_type?.startsWith("image/") && href ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={href} alt={f.file_name ?? t("صورة الفاتورة")} className="mx-auto max-h-[80vh] w-auto max-w-full object-contain" />
                      ) : (
                        <span className="flex items-center gap-3 p-5 font-semibold text-slate-800"><Icon name="documents" className="h-8 w-8 text-rose-600" /> {f.file_name ?? "PDF"}</span>
                      )}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
          {ctx.can("finance", "create") && !cancelled && (
            <form action={addScans}>
              <input type="hidden" name="id" value={v.id} />
              <ScanUpload key={(files ?? []).length} labels={scanLabels(t)} />
              <div className="mt-3 flex justify-end"><SubmitButton className={btnSecondaryCls}>{t("حفظ الصور")}</SubmitButton></div>
            </form>
          )}
        </Card>

        {posted && !cancelled && left > 0 && <AdvanceCredits party={p.id} sales={sales} invoices={[{ id: v.id, serial: v.serial, reference: v.reference, left_amount: left }]} back={`/finance/invoices/${v.id}`} />}

        {(notes.length > 0 || (posted && !cancelled && ctx.can("finance", "create"))) && (
          <Card title={t("إشعارات الخصم والإضافة")} subtitle={t("خصم أو مرتجع يقلل المطلوب، وإضافة تزوده، من غير ما تعدّل الفاتورة")}>
            {notes.map((n) => {
              const st = n.journal_entries?.status;
              return (
                <div key={n.id} className="mb-2 rounded-xl border border-slate-200 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span><b>{t(NOTE_KINDS[n.kind])}</b> <bdi className="num text-slate-500">{n.serial}</bdi> · {date(n.note_date)} · {n.reason}</span>
                    {n.status === "cancelled" ? <Badge tone="slate">{t("ملغى")}</Badge> : (
                      <span className="flex items-center gap-2">
                        {st !== "posted" && <Badge tone={STATUS_BADGES[st ?? "draft"].tone}>{t(STATUS_BADGES[st ?? "draft"].label)}</Badge>}
                        <span className="num font-bold text-slate-900">{n.kind === "add" ? "+" : "−"} {money(n.amount)}</span>
                      </span>
                    )}
                  </div>
                  {n.status === "active" && (
                    <div className="mt-2 flex flex-wrap items-start gap-2">
                      {canApprove && ["submitted", "approved"].includes(st ?? "") && (
                        <form action={approveEntry}>
                          <input type="hidden" name="entry" value={n.entry_id ?? ""} />
                          <input type="hidden" name="invoice" value={v.id} />
                          <SubmitButton className={btnCls}>{t("اعتماد")}</SubmitButton>
                        </form>
                      )}
                      {(canCancel || (st !== "posted" && ctx.can("finance", "edit"))) && (
                        <details>
                          <summary className="cursor-pointer list-none px-2 py-2 text-xs font-bold text-rose-700">{t("إلغاء الإشعار")}</summary>
                          <form action={cancelNote} className="flex flex-wrap gap-2">
                            <input type="hidden" name="id" value={n.id} />
                            <input type="hidden" name="invoice" value={v.id} />
                            <input name="reason" required aria-label={t("سبب الإلغاء")} placeholder={t("سبب الإلغاء")} className={`${inputCls} max-w-xs`} />
                            <button className={btnDangerCls}>{t("تأكيد الإلغاء")}</button>
                          </form>
                        </details>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {posted && !cancelled && ctx.can("finance", "create") && <NoteForm invoice={v.id} taxRate={Number(v.tax_rate)} />}
          </Card>
        )}

        {!cancelled && (ctx.has("voucher.cancel") || (!posted && ctx.can("finance", "edit"))) && (
          <Card title={t("إلغاء الفاتورة")} subtitle={t("تبقى الفاتورة وصورتها في الأرشيف وعليها علامة ملغاة، ويُعكس قيدها إن وُجد.")}>
            <form action={cancelInvoice} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={v.id} />
              <input name="reason" required aria-label={t("سبب الإلغاء")} placeholder={t("سبب الإلغاء")} className={`${inputCls} max-w-md flex-1`} />
              <button className={btnDangerCls}>{t("إلغاء الفاتورة")}</button>
            </form>
          </Card>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Badge tone="slate">{t(DIRECTIONS[v.direction])}</Badge>
          {entry ? (
            <Link href={`/finance/journal/${entry.id}`} className="inline-flex items-center gap-2 text-brand hover:underline">
              {t("القيد المحاسبي")} #{entry.entry_no} <Badge tone={STATUS_BADGES[entry.status]?.tone ?? "slate"}>{t(STATUS_BADGES[entry.status]?.label ?? entry.status)}</Badge>
            </Link>
          ) : <span>{t("محفوظة في الأرشيف فقط، غير مسجلة في الحسابات")}</span>}
        </div>
        <RecordHistory id={v.id} />
      </div>
    </div>
  );
}
