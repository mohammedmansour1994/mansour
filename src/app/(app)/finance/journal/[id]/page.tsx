import { peopleNames } from "@/lib/people";
import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, STATUS_BADGES, accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { cardLabel, getCards } from "@/lib/cards";
import { signedUrls } from "@/lib/storage";
import { Badge, ButtonLink, Card, Dl, Flash, PageHeader, btnCls, btnDangerCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { canEditEntry, canEditVoucher } from "@/lib/entry-edit";
import { entryAction } from "../../actions";
import { Attachments } from "@/components/Attachments";

const DECISION: Record<string, { label: string; icon: string; color: string }> = {
  submitted: { label: "أُرسل للاعتماد", icon: "send", color: "bg-amber-500" },
  approved: { label: "اعتُمد", icon: "ok", color: "bg-sky-600" },
  rejected: { label: "رُفض", icon: "bad", color: "bg-rose-600" },
  posted: { label: "رُحِّل إلى الأستاذ العام", icon: "post", color: "bg-emerald-600" },
  edited: { label: "عُدّل", icon: "journal", color: "bg-amber-500" },
  reversed: { label: "عُكس", icon: "undo", color: "bg-violet-600" },
};

export default async function JournalDetail({ params, searchParams }: PageProps<"/finance/journal/[id]">) {
  const ctx = await requirePerm("finance", "view");
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang, money, date, locale } = await getI18n();
  const supabase = await createClient();

  const { data: e } = await supabase.from("journal_entries").select("*").eq("id", id).maybeSingle();
  if (!e) return <RecordElsewhere table="journal_entries" id={id} back={`/finance/journal/${id}`} />;
  const [cards, gl, { data: lines }, { data: hist }] = await Promise.all([
    getCards(),
    loadGl(supabase),
    supabase
      .from("journal_lines")
      .select("*, employees(full_name_ar, full_name_en), vehicles(plate_no), cost_centers(code, name_ar, name_en)")
      .eq("entry_id", id)
      .order("line_no"),
    supabase.from("journal_approvals").select("*").eq("entry_id", id).order("at"),
  ]);
  // a voucher entry: link to the voucher and show its documents and the request's documents too
  const { data: voucher } = await supabase.from("vouchers").select("id, voucher_no, request_id, status, type").or(`entry_id.eq.${id},cancel_entry_id.eq.${id}`).maybeSingle();
  const { data: invoice } = voucher ? { data: null } : await supabase.from("invoices").select("id").eq("entry_id", id).eq("status", "active").maybeSingle();
  const actorIds = [...new Set([e.created_by, ...(hist ?? []).map((h) => h.actor)].filter(Boolean))];
  const names = await peopleNames(supabase, actorIds);
  const who = (uid: string | null) => (uid && names.get(uid)) || "—";
  const attachment = e.attachment_path ? (await signedUrls(supabase, [e.attachment_path])).get(e.attachment_path) : null;
  const company = ctx.companies.find((c) => c.id === e.company_id);
  const st = STATUS_BADGES[e.status];
  const dt = (s: string) => new Date(s).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const D = (lines ?? []).reduce((s, l) => s + Number(l.debit), 0);
  const C = (lines ?? []).reduce((s, l) => s + Number(l.credit), 0);
  const canAct = ctx.can("finance", "create") || ctx.can("finance", "edit");
  const finalLevel = e.approved_levels + 1 >= e.required_levels;

  const card = (cid: string | null) => { const c = cid && cards.find((x) => x.id === cid); return c ? `${t("بطاقة")} ${cardLabel(c)}` : null; };

  // an entry that belongs to a document is corrected on the document
  const editHref = voucher
    ? canEditVoucher(ctx, voucher) && !e.reverses_entry_id ? `/finance/vouchers/${voucher.id}/edit` : null
    : canEditEntry(ctx, e) ? `/finance/journal/${e.id}/edit` : invoice && ctx.can("finance", "edit") ? `/finance/invoices/${invoice.id}/edit` : null;

  const act = (action: string, label: string, cls: string, icon: string, extra?: React.ReactNode) => (
    <form action={entryAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="action" value={action} />
      {extra}
      <button className={cls}>
        <Icon name={icon} className="h-4 w-4" /> {label}
      </button>
    </form>
  );

  return (
    <div>
      <PageHeader
        module="finance"
        icon="journal"
        title={`${t("قيد رقم")} #${e.entry_no}`}
        subtitle={e.description}
        actions={<Badge tone={st.tone}>{t(st.label)}</Badge>}
      />
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />

      {canAct && e.status !== "reversed" && (e.status !== "rejected" || editHref) && (
        <div className="card rise mb-6 flex flex-wrap items-center gap-3 p-4">
          <span className="text-sm font-semibold text-slate-600">{t("الإجراءات:")}</span>
          {editHref && <ButtonLink href={editHref} variant="secondary" icon="journal">{t("تعديل")}</ButtonLink>}
          {e.status === "draft" && (
            <>
              {act("submit", t("ترحيل القيد"), btnCls, "post")}
              {act("delete", t("حذف المسودة"), btnDangerCls, "close")}
            </>
          )}
          {e.status === "submitted" && (
            <>
              {act(
                finalLevel ? "approve_post" : "approve",
                finalLevel ? t("اعتماد وترحيل") : t("اعتماد"),
                btnCls,
                "ok",
                <input name="comment" placeholder={t("ملاحظة (اختياري)")} className={`${inputCls} h-10 w-56`} />,
              )}
              {act(
                "reject",
                t("رفض وإرجاع"),
                btnDangerCls,
                "bad",
                <input name="comment" required placeholder={t("سبب الرفض")} className={`${inputCls} h-10 w-56`} />,
              )}
            </>
          )}
          {e.status === "approved" && act("post", t("ترحيل إلى الأستاذ العام"), btnCls, "post")}
          {e.status === "posted" &&
            act(
              "reverse",
              t("عكس القيد"),
              btnSecondaryCls,
              "undo",
              <>
                <input type="date" name="date" defaultValue={todayIso()} className={`${inputCls} h-10 w-40`} />
                <input name="comment" placeholder={t("سبب العكس")} className={`${inputCls} h-10 w-56`} />
              </>,
            )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card title={t("سطور القيد")} pad={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-y border-slate-200 bg-slate-50/80 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-3 text-start">{t("الحساب")}</th>
                    <th className="px-4 py-3 text-start">{t("البيان")}</th>
                    <th className="px-4 py-3 text-start">{t("التوزيع")}</th>
                    <th className="px-4 py-3 text-end">{t("مدين")}</th>
                    <th className="px-4 py-3 text-end">{t("دائن")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(lines ?? []).map((l) => {
                    const a = gl.byId.get(l.account_id);
                    const dims = [
                      l.cost_centers && `${l.cost_centers.code}`,
                      l.employees && (lang === "en" ? l.employees.full_name_en || l.employees.full_name_ar : l.employees.full_name_ar),
                      l.vehicles?.plate_no,
                      l.platform,
                      card(l.card_id),
                    ].filter(Boolean);
                    return (
                      <tr key={l.id}>
                        <td className="px-4 py-3">
                          <span className="num text-slate-400">{a?.code}</span> {accLabel(a, lang)}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{l.description}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{dims.join(" · ") || "—"}</td>
                        <td className="num px-4 py-3 text-end">{Number(l.debit) ? money(l.debit) : ""}</td>
                        <td className="num px-4 py-3 text-end">{Number(l.credit) ? money(l.credit) : ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold">
                  <tr>
                    <td className="px-4 py-3" colSpan={3}>{t("الإجمالي")}</td>
                    <td className="num px-4 py-3 text-end">{money(D)}</td>
                    <td className="num px-4 py-3 text-end">{money(C)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </div>

        <div>
          <Card title={t("بيانات القيد")}>
            <Dl
              rows={[
                [t("الشركة"), company ? (lang === "en" ? company.name_en || company.name : company.name) : "—"],
                [t("التاريخ"), date(e.entry_date)],
                [t("المصدر"), t(SOURCE_LABELS[e.source] ?? e.source)],
                [t("المرجع"), e.reference ?? "—"],
                [t("المبلغ"), <span key="a" className="num">{money(e.total || D)}</span>],
                [t("الاعتمادات المطلوبة"), <span key="l" className="num">{e.approved_levels}/{e.required_levels || "—"}</span>],
                [t("أنشأه"), who(e.created_by)],
                [
                  t("المرفق"),
                  attachment ? (
                    <a key="f" href={attachment} target="_blank" className="text-brand hover:underline">{e.attachment_name ?? t("عرض")}</a>
                  ) : (
                    "—"
                  ),
                ],
                ...(voucher
                  ? [[t("السند"), <Link key="v" href={`/finance/vouchers/${voucher.id}`} className="font-semibold text-brand hover:underline" dir="ltr">{voucher.voucher_no}</Link>] as [string, React.ReactNode]]
                  : []),
                ...(e.reverses_entry_id
                  ? [[t("يعكس القيد"), <Link key="r" href={`/finance/journal/${e.reverses_entry_id}`} className="text-brand hover:underline">{t("فتح")}</Link>] as [string, React.ReactNode]]
                  : []),
                ...(e.reversed_by_entry_id
                  ? [[t("عُكس بالقيد"), <Link key="r2" href={`/finance/journal/${e.reversed_by_entry_id}`} className="text-brand hover:underline">{t("فتح")}</Link>] as [string, React.ReactNode]]
                  : []),
              ]}
            />
          </Card>

          <Attachments
            entityType="journal_entry"
            entityIds={[
              { type: "journal_entry", id: e.id },
              ...(voucher ? [{ type: "voucher", id: voucher.id }] : []),
              ...(voucher?.request_id ? [{ type: "payment_request", id: voucher.request_id }] : []),
            ]}
            companyId={e.company_id}
            back={`/finance/journal/${e.id}`}
            canAdd={canAct && !voucher}
          />

          <Card title={t("سجل القيد")}>
            <ol className="relative space-y-5 border-s-2 border-slate-100 ps-6">
              <li className="relative">
                <span className="absolute -start-[33px] grid h-6 w-6 place-items-center rounded-full bg-slate-400 text-white ring-4 ring-white">
                  <Icon name="plus" className="h-3.5 w-3.5" />
                </span>
                <div className="text-sm font-medium text-slate-800">{t("أُنشئ القيد")}</div>
                <div className="text-xs text-slate-500">{who(e.created_by)} · {dt(e.created_at)}</div>
              </li>
              {(hist ?? []).map((h) => {
                const d = DECISION[h.decision] ?? DECISION.submitted;
                return (
                  <li key={h.id} className="relative">
                    <span className={`absolute -start-[33px] grid h-6 w-6 place-items-center rounded-full ${d.color} text-white ring-4 ring-white`}>
                      <Icon name={d.icon} className="h-3.5 w-3.5" />
                    </span>
                    <div className="text-sm font-medium text-slate-800">
                      {t(d.label)} {h.decision === "approved" && <span className="text-xs text-slate-500">({t("مستوى")} {h.level})</span>}
                    </div>
                    <div className="text-xs text-slate-500">{who(h.actor)} · {dt(h.at)}</div>
                    {h.comment && <div className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">{h.comment}</div>}
                  </li>
                );
              })}
            </ol>
            {e.rejected_reason && e.status === "draft" && (
              <div className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{t("سبب الرفض:")} {e.rejected_reason}</div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
