import { peopleNames } from "@/lib/people";
import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { PAY_METHODS, PAYEE_TYPES, PRIORITY, REQ_EVENTS, REQ_STATUS, REQ_STEPS, paysDirectly } from "@/lib/spend";
import { PaySource } from "@/components/PaySource";
import { Badge, Card, Dl, Field, Flash, PageHeader, btnCls, btnDangerCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { Attachments } from "@/components/Attachments";
import { RequestForm } from "@/components/RequestForm";
import { issuePaymentVoucher, requestAction } from "../../spend-actions";

export default async function RequestDetail({ params, searchParams }: PageProps<"/finance/requests/[id]">) {
  const ctx = await getCtx();
  const { id } = await params;
  const sp = await searchParams;
  const { t, lang, money, date, locale } = await getI18n();
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("payment_requests")
    .select("*, employees(full_name_ar, full_name_en, employee_no), parties(name), cost_centers(code, name_ar, name_en), vehicles(plate_no)")
    .eq("id", id)
    .maybeSingle();
  if (!r) return <RecordElsewhere table="payment_requests" id={id} back={`/finance/requests/${id}`} />;
  const me = ctx.profile.id;
  const mine = r.requested_by === me;
  const editable = mine && ["draft", "returned"].includes(r.status);
  const { count: fileCount } = await supabase
    .from("attachments")
    .select("id", { count: "exact", head: true })
    .eq("entity_type", "payment_request")
    .eq("entity_id", id);

  if (editable && sp.edit) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader module="finance" icon="send" title={`${t("تعديل الطلب")} ${r.req_no ?? ""}`} />
        <Flash error={sp1(sp, "error") || undefined} />
        <RequestForm values={r as Record<string, string | number | null>} hasFiles={(fileCount ?? 0) > 0} />
      </div>
    );
  }

  const [gl, { data: events }, { data: voucher }] = await Promise.all([
    loadGl(supabase),
    supabase.from("request_events").select("*").eq("request_id", id).order("at"),
    r.voucher_id ? supabase.from("vouchers").select("id, voucher_no, entry_id, voucher_date").eq("id", r.voucher_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const actorIds = [...new Set([r.requested_by, r.reviewed_by, r.approved_by, r.final_approved_by, ...(events ?? []).map((e) => e.actor)].filter(Boolean))] as string[];
  const names = await peopleNames(supabase, actorIds);
  const who = (u: string | null) => (u && names.get(u)) || "—";
  const dt = (s: string) => new Date(s).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
  const direct = paysDirectly(ctx);
  // for whoever pays directly there is nothing between the request and the payment
  const ready = direct && ["submitted", "reviewed", "approved"].includes(r.status);
  const st = ready ? { ...REQ_STATUS.approved, label: "جاهز للصرف", step: 1 } : REQ_STATUS[r.status];
  const steps = direct ? [REQ_STEPS[0], REQ_STEPS[3], REQ_STEPS[4]] : REQ_STEPS;
  const emp = r.employees as { full_name_ar: string; full_name_en: string | null; employee_no: string | null } | null;
  const payee = emp ? (lang === "en" ? emp.full_name_en || emp.full_name_ar : emp.full_name_ar) : (r.parties as { name: string } | null)?.name ?? r.payee_name ?? "—";
  const cc = r.cost_centers as { code: string; name_ar: string; name_en: string | null } | null;
  const company = ctx.companies.find((c) => c.id === r.company_id);

  // whoever pays directly needs no review or approval: paying the request settles it
  const canReview = !direct && r.status === "submitted" && !mine && ctx.has("pr.review");
  const canApprove =
    !direct && r.status === "reviewed" && !mine && r.reviewed_by !== me &&
    r.approvals_done === 0 && ctx.has("pr.approve");
  const canPay = direct ? ready : r.status === "approved" && !mine && ctx.has("voucher.issue");
  const step = st.step;

  // sending back goes through the step the request is at
  const back = r.status === "submitted" ? "review_" : "";
  const decision = (prefix: "" | "review_", title: string, canApproveHere = true) => (
    <Card title={title}>
      <form action={requestAction} className="space-y-3">
        <input type="hidden" name="id" value={r.id} />
        <textarea name="comment" rows={2} placeholder={t("ملاحظة (مطلوبة عند الإرجاع أو الرفض)")} className={`${inputCls} h-auto py-2.5`} />
        <div className="flex flex-wrap gap-2">
          {canApproveHere && <button name="action" value={`${prefix}approve`} className={btnCls}><Icon name="ok" className="h-4 w-4" /> {prefix === "review_" ? t("موافقة وإحالة للاعتماد") : t("اعتماد")}</button>}
          <button name="action" value={`${back}return`} className={btnSecondaryCls}><Icon name="undo" className="h-4 w-4" /> {t("إعادة للتعديل")}</button>
          <button name="action" value={`${back}reject`} className={btnDangerCls}><Icon name="bad" className="h-4 w-4" /> {t("رفض")}</button>
        </div>
      </form>
    </Card>
  );


  return (
    <div>
      <PageHeader
        module="finance"
        icon="send"
        title={`${t("طلب صرف")} ${r.req_no ?? t("(مسودة)")}`}
        subtitle={r.description}
        actions={<Badge tone={st.tone}>{t(st.label)}</Badge>}
      />
      <Flash ok={sp.ok ? t("تم بنجاح") : undefined} error={sp1(sp, "error") || undefined} />

      {/* stepper */}
      <div className="card rise mb-6 overflow-x-auto p-5">
        <ol className="flex min-w-[560px] items-center">
          {steps.map((s, i) => {
            const done = step > i || (r.status === "paid" && i <= 4);
            const cur = step === i && !["rejected", "cancelled", "paid"].includes(r.status);
            return (
              <li key={s} className="flex flex-1 items-center gap-2 last:flex-none">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? "bg-brand text-white" : cur ? "bg-amber-400 text-white ring-4 ring-amber-100" : "bg-slate-100 text-slate-400"}`}>
                  {done ? <Icon name="ok" className="h-4 w-4" /> : i + 1}
                </span>
                <span className={`whitespace-nowrap text-sm ${done || cur ? "font-semibold text-slate-800" : "text-slate-400"}`}>{t(s)}</span>
                {i < steps.length - 1 && <span className={`mx-2 h-0.5 flex-1 rounded ${done ? "bg-brand" : "bg-slate-200"}`} />}
              </li>
            );
          })}
        </ol>
        {["rejected", "cancelled"].includes(r.status) && (
          <p className="mt-3 text-sm text-rose-700">{t(st.label)}{r.last_comment ? ` — ${r.last_comment}` : ""}</p>
        )}
      </div>

      {r.status === "returned" && r.last_comment && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <b>{t("سبب الإرجاع:")}</b> {r.last_comment}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-0 xl:col-span-2">
          <Card>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-sm text-slate-500">{t("المبلغ المطلوب")}</div>
                <div className="num text-4xl font-bold text-slate-900">{money(r.amount)}</div>
              </div>
              {r.priority === "urgent" && <Badge tone="red">{t(PRIORITY.urgent)}</Badge>}
            </div>
            <Dl
              rows={[
                [t("المستفيد"), `${payee} (${t(PAYEE_TYPES[r.payee_type])})`],
                [t("بند الصرف"), `${gl.byId.get(r.account_id)?.code ?? ""} · ${accLabel(gl.byId.get(r.account_id), lang)}`],
                [t("الشركة"), company ? (lang === "en" ? company.name_en || company.name : company.name) : "—"],
                [t("مركز التكلفة"), cc ? `${cc.code} · ${lang === "en" ? cc.name_en || cc.name_ar : cc.name_ar}` : "—"],
                [t("السيارة"), (r.vehicles as { plate_no: string } | null)?.plate_no ?? "—"],
                [t("تاريخ الطلب"), date(r.request_date)],
                [t("مطلوب قبل"), date(r.needed_by)],
                [t("مقدم الطلب"), who(r.requested_by)],
                [t("المراجع"), r.reviewed_by ? `${who(r.reviewed_by)} · ${dt(r.reviewed_at)}` : "—"],
                [t("المعتمد"), r.approved_by ? `${who(r.approved_by)} · ${dt(r.approved_at)}` : "—"],
                ...(r.required_approvals > 1
                  ? [[t("الاعتماد النهائي"), r.final_approved_by ? `${who(r.final_approved_by)} · ${dt(r.final_approved_at)}` : t("بانتظار المدير العام")] as [string, string]]
                  : []),
                ...(voucher
                  ? [[t("سند الصرف"), <Link key="v" href={`/finance/vouchers/${voucher.id}`} className="font-semibold text-brand hover:underline">{voucher.voucher_no}</Link>] as [string, React.ReactNode]]
                  : []),
                ...(voucher?.entry_id
                  ? [[t("القيد المحاسبي"), <Link key="e" href={`/finance/journal/${voucher.entry_id}`} className="font-semibold text-brand hover:underline">{t("فتح القيد")}</Link>] as [string, React.ReactNode]]
                  : []),
              ]}
            />
          </Card>

          <Attachments
            entityType="payment_request"
            entityIds={[{ type: "payment_request", id: r.id }]}
            companyId={r.company_id}
            back={`/finance/requests/${r.id}`}
            canAdd={editable || ctx.has("pr.review")}
            canDelete={editable}
          />

          {editable && (
            <Card title={t("الإجراءات")}>
              <div className="flex flex-wrap gap-2">
                <Link href={`/finance/requests/${r.id}?edit=1`} className={btnSecondaryCls}><Icon name="journal" className="h-4 w-4" /> {t("تعديل")}</Link>
                <form action={requestAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <button name="action" value="submit" className={btnCls}><Icon name="send" className="h-4 w-4" /> {t("إرسال للمراجعة")}</button>
                </form>
                <form action={requestAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <button name="action" value={r.status === "draft" ? "delete" : "cancel"} className={btnDangerCls}>
                    {r.status === "draft" ? t("حذف المسودة") : t("إلغاء الطلب")}
                  </button>
                </form>
              </div>
            </Card>
          )}
          {mine && r.status === "submitted" && (
            <form action={requestAction} className="mb-6">
              <input type="hidden" name="id" value={r.id} />
              <button name="action" value="cancel" className={btnDangerCls}>{t("سحب الطلب وإلغاؤه")}</button>
            </form>
          )}
          {canReview && decision("review_", t("مراجعة الإدارة المالية"))}
          {canApprove && decision("", t("اعتماد الطلب"))}
          {canPay && (
            <Card title={t("إصدار سند الصرف")} subtitle={t("يُنشأ القيد المحاسبي ويُرحَّل تلقائياً عند إصدار السند")}>
              <form action={issuePaymentVoucher} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <input type="hidden" name="request_id" value={r.id} />
                <Field label={t("يُصرف من") + " *"}>
                  <PaySource name="cash_account_id" accounts={gl.postable.filter((a) => a.is_cash)} />
                </Field>
                <Field label={t("طريقة الدفع")}>
                  <select name="method" className={inputCls}>
                    {Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
                  </select>
                </Field>
                <Field label={t("تاريخ السند") + " *"}>
                  <input type="date" name="voucher_date" required defaultValue={todayIso()} className={inputCls} />
                </Field>
                <Field label={t("رقم الشيك أو التحويل")}>
                  <input name="reference" className={inputCls} />
                </Field>
                <div className="md:col-span-2">
                  <button className={btnCls}><Icon name="post" className="h-4 w-4" /> {t("إصدار السند وترحيله")} ({money(r.amount)})</button>
                </div>
              </form>
            </Card>
          )}
          {direct && !mine && ["submitted", "reviewed"].includes(r.status) && decision("", t("إرجاع الطلب أو رفضه"), false)}
        </div>

        <Card title={t("سجل الطلب والتدقيق")}>
          <ol className="relative space-y-5 border-s-2 border-slate-100 ps-6">
            <li className="relative">
              <span className="absolute -start-[33px] grid h-6 w-6 place-items-center rounded-full bg-slate-400 text-white ring-4 ring-white">
                <Icon name="plus" className="h-3.5 w-3.5" />
              </span>
              <div className="text-sm font-medium text-slate-800">{t("أُنشئ الطلب")}</div>
              <div className="text-xs text-slate-500">{who(r.requested_by)} · {dt(r.created_at)}</div>
            </li>
            {(events ?? []).map((e) => {
              const d = REQ_EVENTS[e.action] ?? REQ_EVENTS.submitted;
              return (
                <li key={e.id} className="relative">
                  <span className={`absolute -start-[33px] grid h-6 w-6 place-items-center rounded-full ${d.color} text-white ring-4 ring-white`}>
                    <Icon name={d.icon} className="h-3.5 w-3.5" />
                  </span>
                  <div className="text-sm font-medium text-slate-800">{t(d.label)}</div>
                  <div className="text-xs text-slate-500">{who(e.actor)} · {dt(e.at)}</div>
                  {e.comment && <div className="mt-1 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">{e.comment}</div>}
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </div>
  );
}
