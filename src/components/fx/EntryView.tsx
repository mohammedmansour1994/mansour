import Link from "next/link";
import { peopleNames } from "@/lib/people";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, STATUS_BADGES, accLabel, loadGl, sp1 } from "@/lib/gl";
import { cardLabel, getCards } from "@/lib/cards";
import { signedUrls } from "@/lib/storage";
import { canDeleteEntry, canEditEntry, canEditVoucher, deleteLabels } from "@/lib/entry-edit";
import { entryAction } from "@/app/(app)/finance/actions";
import { Attachments } from "../Attachments";
import { DeleteEntry } from "../DeleteEntry";
import { Icon } from "../Icon";
import { RecordElsewhere } from "../RecordElsewhere";
import { Badge, ButtonLink, Flash, btnCls, btnDangerCls, inputCls } from "../ui";
import { Switch } from "./Client";

const DECISION: Record<string, { label: string; icon: string; color: string }> = {
  submitted: { label: "أُرسل للاعتماد", icon: "send", color: "bg-amber-500" },
  approved: { label: "اعتُمد", icon: "ok", color: "bg-sky-600" },
  rejected: { label: "رُفض", icon: "bad", color: "bg-rose-600" },
  posted: { label: "رُحِّل إلى الأستاذ العام", icon: "post", color: "bg-emerald-600" },
  edited: { label: "عُدّل", icon: "journal", color: "bg-amber-500" },
  reversed: { label: "حُذف", icon: "undo", color: "bg-violet-600" },
};

/** One journal entry with everything about it: details, lines, T accounts, related entries, documents and its history. */
export async function EntryView({ id, sp, back }: { id: string; sp: Record<string, string | string[] | undefined>; back: string }) {
  const ctx = await requirePerm("finance", "view");
  const { t, lang, money, date, locale } = await getI18n();
  const supabase = await createClient();

  const { data: e } = await supabase.from("journal_entries").select("*").eq("id", id).maybeSingle();
  if (!e) return <RecordElsewhere table="journal_entries" id={id} back={`/finance/journal/${id}`} />;
  const [cards, gl, { data: lines }, { data: hist }, { data: voucher }] = await Promise.all([
    getCards(),
    loadGl(supabase),
    supabase
      .from("journal_lines")
      .select("*, employees(full_name_ar, full_name_en), vehicles(plate_no), cost_centers(code, name_ar, name_en), parties(name, name_en)")
      .eq("entry_id", id)
      .order("line_no"),
    supabase.from("journal_approvals").select("*").eq("entry_id", id).order("at"),
    // a voucher entry: link to the voucher and show its documents and the request's documents too
    supabase.from("vouchers").select("id, voucher_no, request_id, status, type, invoice_id").or(`entry_id.eq.${id},cancel_entry_id.eq.${id}`).maybeSingle(),
  ]);
  const { data: invoice } = voucher ? { data: null } : await supabase.from("invoices").select("id, serial, status").eq("entry_id", id).maybeSingle();

  // entries tied to this one: what undid it, the invoice a voucher settled, the vouchers that settled an invoice
  const [{ data: links }, { data: paid }] = await Promise.all([
    voucher ? supabase.from("voucher_allocations").select("invoice_id").eq("voucher_id", voucher.id) : Promise.resolve({ data: [] }),
    invoice ? supabase.from("voucher_allocations").select("voucher_id").eq("invoice_id", invoice.id) : Promise.resolve({ data: [] }),
  ]);
  const invoiceIds = [...new Set([voucher?.invoice_id, ...(links ?? []).map((x) => x.invoice_id)].filter(Boolean))] as string[];
  const [{ data: byInvoice }, { data: direct }, { data: allocated }] = await Promise.all([
    invoiceIds.length ? supabase.from("invoices").select("entry_id").in("id", invoiceIds) : Promise.resolve({ data: [] }),
    invoice ? supabase.from("vouchers").select("entry_id").eq("invoice_id", invoice.id) : Promise.resolve({ data: [] }),
    paid?.length ? supabase.from("vouchers").select("entry_id").in("id", paid.map((x) => x.voucher_id)) : Promise.resolve({ data: [] }),
  ]);
  const relatedIds = [...new Set([e.reverses_entry_id, e.reversed_by_entry_id, ...[...(byInvoice ?? []), ...(direct ?? []), ...(allocated ?? [])].map((x) => x.entry_id)].filter((x) => x && x !== e.id))] as string[];
  const { data: related } = relatedIds.length ? await supabase.from("journal_entries").select("id, entry_no, entry_date, description, source, status, total").in("id", relatedIds).order("entry_date") : { data: [] };

  const names = await peopleNames(supabase, [...new Set([e.created_by, ...(hist ?? []).map((h) => h.actor)].filter(Boolean))]);
  const who = (uid: string | null) => (uid && names.get(uid)) || "—";
  const attachment = e.attachment_path ? (await signedUrls(supabase, [e.attachment_path])).get(e.attachment_path) : null;
  const company = ctx.companies.find((c) => c.id === e.company_id);
  const st = STATUS_BADGES[e.status];
  const dt = (s: string) => new Date(s).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuwait" });
  const D = (lines ?? []).reduce((s, l) => s + Number(l.debit), 0);
  const C = (lines ?? []).reduce((s, l) => s + Number(l.credit), 0);
  const canAct = ctx.can("finance", "create") || ctx.can("finance", "edit");
  const finalLevel = e.approved_levels + 1 >= e.required_levels;
  const card = (cid: string | null) => { const c = cid && cards.find((x) => x.id === cid); return c ? `${t("بطاقة")} ${cardLabel(c)}` : null; };

  // an entry that belongs to a document is corrected on the document
  const editHref = voucher
    ? canEditVoucher(ctx, voucher) && !e.reverses_entry_id ? `/finance/vouchers/${voucher.id}/edit` : null
    : canEditEntry(ctx, e) ? `/finance/journal/${e.id}/edit` : invoice?.status === "active" && ctx.can("finance", "edit") ? `/finance/invoices/${invoice.id}/edit` : null;
  const del = canDeleteEntry(ctx, e, voucher, invoice);

  const act = (action: string, label: string, cls: string, icon: string, extra?: React.ReactNode) => (
    <form action={entryAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="action" value={action} />
      {extra}
      <button className={cls}><Icon name={icon} className="h-4 w-4" /> {label}</button>
    </form>
  );
  const link = (href: string, label: React.ReactNode) => <Link href={href}>{label}</Link>;
  const info: [string, React.ReactNode][] = [
    [t("الشركة"), company ? (lang === "en" ? company.name_en || company.name : company.name) : "—"],
    [t("التاريخ"), date(e.entry_date)],
    [t("المبلغ"), <span key="a" className="n">{money(e.total || D)}</span>],
    [t("المصدر"), t(SOURCE_LABELS[e.source] ?? e.source)],
    [t("المرجع"), e.reference ?? "—"],
    [t("أنشأه"), who(e.created_by)],
    [t("وقت التسجيل"), dt(e.created_at)],
    ...(e.status === "submitted" && e.required_levels ? [[t("الاعتمادات المطلوبة"), <span key="l" className="n">{e.approved_levels}/{e.required_levels}</span>] as [string, React.ReactNode]] : []),
    ...(voucher ? [[t("السند"), link(`/finance/vouchers/${voucher.id}`, <bdi>{voucher.voucher_no}</bdi>)] as [string, React.ReactNode]] : []),
    ...(invoice ? [[t("الفاتورة"), link(`/finance/invoices/${invoice.id}`, <bdi>{invoice.serial}</bdi>)] as [string, React.ReactNode]] : []),
    ...(attachment ? [[t("المرفق"), <a key="f" href={attachment} target="_blank">{e.attachment_name ?? t("عرض")}</a>] as [string, React.ReactNode]] : []),
  ];

  const table = (
    <div className="fx-x">
      <table className="fx-t">
        <thead><tr><th>{t("الحساب")}</th><th>{t("البيان")}</th><th>{t("التوزيع")}</th><th className="e">{t("مدين")}</th><th className="e">{t("دائن")}</th></tr></thead>
        <tbody>
          {(lines ?? []).map((l) => {
            const a = gl.byId.get(l.account_id);
            const dims = [
              l.cost_centers && `${l.cost_centers.code}`,
              l.employees && (lang === "en" ? l.employees.full_name_en || l.employees.full_name_ar : l.employees.full_name_ar),
              l.parties && (lang === "en" ? l.parties.name_en || l.parties.name : l.parties.name),
              l.vehicles?.plate_no, l.platform, card(l.card_id),
            ].filter(Boolean);
            return (
              <tr key={l.id}>
                <td><span className="n mut">{a?.code}</span> {accLabel(a, lang)}</td><td>{l.description}</td><td className="mut">{dims.join(" · ") || "—"}</td>
                <td className="e n">{Number(l.debit) ? money(l.debit) : ""}</td><td className="e n">{Number(l.credit) ? money(l.credit) : ""}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr><td colSpan={3}>{t("الإجمالي")}</td><td className="e n">{money(D)}</td><td className="e n">{money(C)}</td></tr></tfoot>
      </table>
    </div>
  );
  // the same lines drawn as T accounts: debit on one side, credit on the other
  const accounts = [...new Set((lines ?? []).map((l) => l.account_id))];
  const tee = (
    <div className="fx-ta">
      {accounts.map((aid) => {
        const own = (lines ?? []).filter((l) => l.account_id === aid), a = gl.byId.get(aid);
        const col = (k: "debit" | "credit") => <p>{own.filter((l) => Number(l[k])).map((l) => <span key={l.id} className="n block">{money(l[k])}</span>)}</p>;
        return <div key={aid}><h4>{a?.code} {accLabel(a, lang)}</h4><div><p><small>{t("مدين")}</small></p><p><small>{t("دائن")}</small></p></div><div>{col("debit")}{col("credit")}</div></div>;
      })}
    </div>
  );
  const tabs = [["info", t("معلومات عامة")], ["lines", t("سطور القيد")], ["related", t("القيود المرتبطة")], ["docs", t("المستندات")], ["log", t("سجل القيد")]];

  return (
    <article className="fx-en">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h1>{t("قيد رقم")} <bdi>#{e.entry_no}</bdi></h1><p className="mut mt-0.5">{e.description}</p></div>
          <Badge tone={st.tone}>{t(st.label)}</Badge>
        </div>
        <div className="mt-2 empty:hidden"><Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} /></div>
        {e.status !== "reversed" && (canAct || del) && (editHref || del || ["draft", "submitted", "approved"].includes(e.status)) && (
          <div className="mt-3 flex flex-wrap items-center gap-3 print:hidden">
            {editHref && <ButtonLink href={editHref} variant="secondary" icon="journal">{t("تعديل")}</ButtonLink>}
            {e.status === "draft" && act("submit", t("ترحيل القيد"), btnCls, "post")}
            {e.status === "submitted" && (
              <>
                {act(finalLevel ? "approve_post" : "approve", finalLevel ? t("اعتماد وترحيل") : t("اعتماد"), btnCls, "ok", <input name="comment" aria-label={t("ملاحظة (اختياري)")} placeholder={t("ملاحظة (اختياري)")} className={`${inputCls} h-10 w-56`} />)}
                {act("reject", t("رفض وإرجاع"), btnDangerCls, "bad", <input name="comment" required aria-label={t("سبب الرفض")} placeholder={t("سبب الرفض")} className={`${inputCls} h-10 w-56`} />)}
              </>
            )}
            {e.status === "approved" && act("post", t("ترحيل إلى الأستاذ العام"), btnCls, "post")}
            {del && <DeleteEntry label={t("حذف")} back={sp.del === "1"} id={e.id} no={`#${e.entry_no}`} kind={del} labels={deleteLabels(t)} />}
          </div>
        )}
      </header>
      <nav className="fx-tabs" aria-label={t("أقسام القيد")}>{tabs.map(([k, l]) => <a key={k} href={`#e-${k}`}>{l}</a>)}</nav>
      <section id="e-info"><h3>{t("معلومات عامة")}</h3><dl className="fx-info">{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
      <section id="e-lines"><h3>{t("سطور القيد")}</h3><Switch seg label={t("طريقة العرض")} options={[{ label: t("جدول"), body: table }, { label: t("حرف T"), body: tee }]} /></section>
      <section id="e-related">
        <h3>{t("القيود المرتبطة")} ({related?.length ?? 0})</h3>
        {related?.length ? (
          <div className="fx-x"><table className="fx-t"><thead><tr><th>{t("القيد")}</th><th>{t("التاريخ")}</th><th>{t("البيان")}</th><th>{t("العلاقة")}</th><th className="e">{t("المبلغ")}</th></tr></thead><tbody>
            {related.map((r) => <tr key={r.id}><td><Link href={`/finance/journal?e=${r.id}`}>#{r.entry_no}</Link></td><td><bdi>{date(r.entry_date)}</bdi></td><td>{r.description}</td><td className="mut">{r.id === e.reverses_entry_id ? t("يعكس القيد") : r.id === e.reversed_by_entry_id ? t("القيد العكسي") : t(SOURCE_LABELS[r.source] ?? r.source)}</td><td className="e n">{money(r.total)}</td></tr>)}
          </tbody></table></div>
        ) : <p className="mut text-sm">{t("لا توجد قيود مرتبطة.")}</p>}
      </section>
      <section id="e-docs" className="[&>.card]:mb-0">
        <Attachments
          entityType="journal_entry"
          entityIds={[{ type: "journal_entry", id: e.id }, ...(voucher ? [{ type: "voucher", id: voucher.id }] : []), ...(voucher?.request_id ? [{ type: "payment_request", id: voucher.request_id }] : [])]}
          companyId={e.company_id}
          back={back}
          canAdd={canAct && !voucher}
        />
      </section>
      <section id="e-log">
        <h3>{t("سجل القيد")}</h3>
        <ol className="relative ms-3 space-y-4 border-s-2 border-slate-100 ps-6">
          <li className="relative">
            <span className="absolute -start-[37px] grid h-6 w-6 place-items-center rounded-full bg-slate-500 text-white"><Icon name="plus" className="h-3.5 w-3.5" /></span>
            <div className="text-sm font-medium">{t("أُنشئ القيد")}</div><div className="mut text-xs">{who(e.created_by)} · {dt(e.created_at)}</div>
          </li>
          {(hist ?? []).map((h) => {
            const d = DECISION[h.decision] ?? DECISION.submitted;
            return (
              <li key={h.id} className="relative">
                <span className={`absolute -start-[37px] grid h-6 w-6 place-items-center rounded-full ${d.color} text-white`}><Icon name={d.icon} className="h-3.5 w-3.5" /></span>
                <div className="text-sm font-medium">{t(d.label)} {h.decision === "approved" && <span className="mut text-xs">({t("مستوى")} {h.level})</span>}</div>
                <div className="mut text-xs">{who(h.actor)} · {dt(h.at)}</div>
                {h.comment && <div className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">{h.comment}</div>}
              </li>
            );
          })}
        </ol>
        {e.rejected_reason && e.status === "draft" && <div className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{t("سبب الرفض:")} {e.rejected_reason}</div>}
      </section>
    </article>
  );
}
