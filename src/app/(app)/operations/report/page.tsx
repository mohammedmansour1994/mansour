import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { signedUrls } from "@/lib/storage";
import { PLATFORM_LABELS, type Platform } from "@/lib/ops";
import { Card, Flash, Kpi, PageHeader, btnCls, btnDangerCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { addHandover, deleteHandover } from "../actions";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const isImage = (p: string | null) => !!p && /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(p);

export default async function DailyReportPage({ searchParams }: PageProps<"/operations/report">) {
  const ctx = await requirePerm("operations", "view");
  const sp = await searchParams;
  const { t, lang, locale, money } = await getI18n();
  const supabase = await createClient();
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : iso(new Date());
  const d = new Date(date + "T00:00:00");
  const prev = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1));
  const next = iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
  const back = `/operations/report?date=${date}`;

  const [{ data: drivers }, { data: today }, { data: collected }, { data: handed, error: handErr }] = await Promise.all([
    supabase.from("employees").select("id, full_name_ar, full_name_en, employee_no, status").eq("job_type", "driver").order("full_name_ar").limit(5000),
    supabase.from("driver_daily").select("employee_id, platform, orders, hours, cash_collected").eq("work_date", date).limit(10000),
    supabase.from("driver_daily").select("employee_id, cash_collected").lte("work_date", date).gt("cash_collected", 0).limit(100000),
    supabase
      .from("cash_handovers")
      .select("id, employee_id, handover_date, amount, received_by, reference, receipt_path, receipt_name, notes")
      .lte("handover_date", date)
      .order("created_at", { ascending: false })
      .limit(100000),
  ]);
  const ready = !handErr;
  const D = drivers ?? [];
  const name = (x: { full_name_ar: string; full_name_en: string | null }) => (lang === "en" ? x.full_name_en || x.full_name_ar : x.full_name_ar);
  const dMap = new Map(D.map((x) => [x.id, x]));

  type Line = { orders: number; hours: number; cash: number; handed: number; balance: number; platforms: Set<string> };
  const lines = new Map<string, Line>();
  const line = (id: string) => lines.get(id) ?? lines.set(id, { orders: 0, hours: 0, cash: 0, handed: 0, balance: 0, platforms: new Set() }).get(id)!;
  for (const r of today ?? []) {
    const l = line(r.employee_id);
    l.orders += r.orders;
    l.hours += Number(r.hours);
    l.cash += Number(r.cash_collected);
    if (r.orders > 0 || Number(r.hours) > 0) l.platforms.add(r.platform);
  }
  for (const r of collected ?? []) line(r.employee_id).balance += Number(r.cash_collected);
  const H = handed ?? [];
  for (const h of H) {
    const l = line(h.employee_id);
    l.balance -= Number(h.amount);
    if (h.handover_date === date) l.handed += Number(h.amount);
  }
  const rows = [...lines.entries()]
    .filter(([, l]) => l.orders || l.hours || l.cash || l.handed || Math.abs(l.balance) >= 0.0005)
    .map(([id, l]) => ({ id, emp: dMap.get(id), ...l }))
    .filter((r) => r.emp)
    .sort((a, b) => b.balance - a.balance || b.orders - a.orders);

  const tot = rows.reduce(
    (s, r) => ({ orders: s.orders + r.orders, cash: s.cash + r.cash, handed: s.handed + r.handed, balance: s.balance + r.balance }),
    { orders: 0, cash: 0, handed: 0, balance: 0 },
  );
  const todays = H.filter((h) => h.handover_date === date);
  const urls = await signedUrls(supabase, todays.map((h) => h.receipt_path ?? "").filter(Boolean));
  const dayLabel = d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const canAdd = ctx.can("operations", "create");
  const canDel = ctx.can("operations", "delete");
  const active = D.filter((x) => x.status === "active");

  return (
    <div>
      <PageHeader
        module="operations"
        icon="receipt"
        title={t("التقرير اليومي وتسليم الكاش")}
        subtitle={t("الطلبات والكاش المحصّل والمسلَّم للشركة والمتبقي مع كل سائق")}
        actions={
          <Link href={`/operations/daily?date=${date}`} className={btnSecondaryCls}>
            {t("إدخال السجل اليومي")}
          </Link>
        }
      />
      <Flash
        ok={sp.ok === "cash" ? t("تم تسجيل تسليم الكاش.") : sp.ok === "deleted" ? t("تم الحذف.") : undefined}
        error={typeof sp.error === "string" ? t(sp.error) : undefined}
      />
      {!ready && (
        <p className="mb-6 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          {t("تسليم الكاش يحتاج تحديث قاعدة البيانات 0007 أولاً.")}
        </p>
      )}

      <form className="card mb-6 flex flex-wrap items-center gap-2 p-3 md:p-4 print:hidden">
        <Link href={`/operations/report?date=${prev}`} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50" aria-label={t("اليوم السابق")}>
          {lang === "ar" ? "›" : "‹"}
        </Link>
        <input type="date" name="date" defaultValue={date} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
        <Link href={`/operations/report?date=${next}`} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50" aria-label={t("اليوم التالي")}>
          {lang === "ar" ? "‹" : "›"}
        </Link>
        <button className="h-10 rounded-xl bg-ink px-4 text-sm font-semibold text-white">{t("عرض")}</button>
        <span className="ms-auto text-sm font-semibold text-slate-600">{dayLabel}</span>
      </form>
      <p className="mb-4 hidden text-sm font-semibold print:block">{t("التقرير اليومي وتسليم الكاش")} · {dayLabel}</p>

      <div className="stagger mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi module="operations" icon="route" label={t("طلبات اليوم")} value={tot.orders.toLocaleString()} />
        <Kpi module="operations" icon="money" label={t("الكاش المحصّل اليوم")} value={money(tot.cash)} />
        <Kpi module="operations" icon="ok" label={t("الكاش المسلَّم للشركة اليوم")} value={money(tot.handed)} />
        <Kpi module="operations" icon="wallet" label={t("كاش متبقٍ مع السائقين")} value={money(tot.balance)} negative={tot.balance > 0.0005} />
      </div>

      {canAdd && ready && (
        <Card title={t("تسجيل تسليم كاش للشركة")} subtitle={t("المبلغ الذي سلّمه السائق، مع صورة المستند الموقّع")} className="print:hidden">
          <form id="cash" action={addHandover} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input type="hidden" name="back" value={back} />
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("السائق")} *</span>
              <select name="employee_id" required className={inputCls} defaultValue="">
                <option value="" disabled>{t("اختر السائق")}</option>
                {active.map((x) => {
                  const b = lines.get(x.id)?.balance ?? 0;
                  return (
                    <option key={x.id} value={x.id}>
                      {name(x)}{x.employee_no ? ` · ${x.employee_no}` : ""}{b > 0.0005 ? ` · ${t("عليه")} ${money(b)}` : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("المبلغ المسلَّم (د.ك)")} *</span>
              <input name="amount" required inputMode="decimal" placeholder="0.000" className={`${inputCls} num`} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("تاريخ التسليم")} *</span>
              <input type="date" name="handover_date" required defaultValue={date} className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("المستلم في الشركة")}</span>
              <input name="received_by" placeholder={ctx.profile.full_name ?? ""} className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("رقم المستند / الإيصال")}</span>
              <input name="reference" className={inputCls} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("صورة المستند")}</span>
              <input
                type="file"
                name="receipt"
                accept="image/*,application/pdf"
                className="block w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-orange-600 file:px-3 file:py-1.5 file:text-white"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{t("ملاحظات")}</span>
              <input name="notes" className={inputCls} />
            </label>
            <div className="flex items-end">
              <button className={`${btnCls} w-full justify-center`}>
                <Icon name="ok" className="h-4 w-4" /> {t("حفظ التسليم")}
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card title={t("تقرير السائقين لهذا اليوم")} subtitle={t("المتبقي = كل الكاش المحصّل حتى هذا اليوم − كل ما سُلّم للشركة")} pad={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-[12px] text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-start font-medium">{t("السائق")}</th>
                <th className="px-4 py-2.5 text-start font-medium">{t("مكان العمل")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("الطلبات")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("الساعات")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("الكاش المحصّل")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("المسلَّم للشركة")}</th>
                <th className="px-4 py-2.5 text-end font-medium">{t("المتبقي مع السائق")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">{t("لا توجد بيانات لهذا اليوم.")}</td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="px-4 py-2.5">
                    <Link href={`/employees/${r.id}`} className="font-semibold text-slate-800 hover:text-brand">{name(r.emp!)}</Link>
                    {r.emp!.employee_no && <span className="ms-2 text-xs text-slate-400">{r.emp!.employee_no}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{[...r.platforms].map((p) => t(PLATFORM_LABELS[p as Platform] ?? p)).join("، ") || "—"}</td>
                  <td className="num px-4 py-2.5 text-end">{r.orders || "—"}</td>
                  <td className="num px-4 py-2.5 text-end">{r.hours || "—"}</td>
                  <td className="num px-4 py-2.5 text-end">{r.cash ? money(r.cash) : "—"}</td>
                  <td className="num px-4 py-2.5 text-end text-emerald-700">{r.handed ? money(r.handed) : "—"}</td>
                  <td className={`num px-4 py-2.5 text-end font-bold ${r.balance > 0.0005 ? "text-coral" : r.balance < -0.0005 ? "text-sky-700" : "text-slate-400"}`}>{money(r.balance)}</td>
                </tr>
              ))}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-slate-200 font-bold">
                  <td className="px-4 py-2.5" colSpan={2}>{t("الإجمالي")}</td>
                  <td className="num px-4 py-2.5 text-end">{tot.orders.toLocaleString()}</td>
                  <td />
                  <td className="num px-4 py-2.5 text-end">{money(tot.cash)}</td>
                  <td className="num px-4 py-2.5 text-end text-emerald-700">{money(tot.handed)}</td>
                  <td className="num px-4 py-2.5 text-end text-coral">{money(tot.balance)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>

      {ready && (
        <Card title={t("مستندات تسليم الكاش لهذا اليوم")} subtitle={`${todays.length} ${t("تسليم")}`}>
          {todays.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">{t("لم يُسجَّل أي تسليم في هذا اليوم.")}</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {todays.map((h) => {
                const emp = dMap.get(h.employee_id);
                const url = h.receipt_path ? urls.get(h.receipt_path) : undefined;
                return (
                  <div key={h.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    {url ? (
                      <a href={url} target="_blank" rel="noreferrer" className="block bg-slate-50">
                        {isImage(h.receipt_path) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={url} alt={t("صورة المستند")} className="h-44 w-full object-cover" />
                        ) : (
                          <div className="grid h-44 place-items-center text-slate-500"><Icon name="documents" className="h-10 w-10" />{h.receipt_name}</div>
                        )}
                      </a>
                    ) : (
                      <div className="grid h-20 place-items-center bg-amber-50 text-xs font-semibold text-amber-700">{t("بدون صورة مستند")}</div>
                    )}
                    <div className="space-y-1 p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">{emp ? name(emp) : "—"}</span>
                        <span className="num font-extrabold text-emerald-700">{money(Number(h.amount))}</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {t("المستلم")}: {h.received_by || "—"}{h.reference ? ` · ${t("رقم")} ${h.reference}` : ""}
                      </div>
                      {h.notes && <div className="text-xs text-slate-500">{h.notes}</div>}
                      {canDel && (
                        <form action={deleteHandover} className="pt-1 print:hidden">
                          <input type="hidden" name="id" value={h.id} />
                          <input type="hidden" name="back" value={back} />
                          <button className={btnDangerCls}>{t("حذف")}</button>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
