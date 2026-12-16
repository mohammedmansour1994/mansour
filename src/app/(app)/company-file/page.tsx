import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { signedUrls } from "@/lib/storage";
import { addDocument, deleteDocument } from "@/lib/document-actions";
import { COMPANY_LEGACY_DOCS, COMPANY_REQUIRED_DOCS, DOC_TYPES } from "@/lib/labels";
import { Flash, PageHeader, btnSecondaryCls } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { SubmitButton } from "@/components/SubmitButton";

type Doc = {
  id: string;
  doc_type: string;
  doc_no: string | null;
  expiry_date: string | null;
  file_path: string | null;
  file_name: string | null;
  notes: string | null;
  created_at: string;
};

const ICON_FOR: Record<string, string> = {
  "الرخصة التجارية": "companies",
  "مستخرج الرخصة / السجل التجاري": "documents",
  "عقد التأسيس": "journal",
  "البطاقة المدنية لصاحب الشركة": "users",
  "بيانات المستفيدين": "groups",
  "اعتماد التوقيع": "permissions",
  "شهادة بيانات البنك": "finance",
  "كشف العمالة (القوى العاملة)": "employees",
  "عقد طلبات": "party",
  "عقد كيتا": "party",
  "عقود السيارات (إيجار / شراء)": "vehicles",
  "عقد إيجار المكتب": "balance",
  "ترخيص بلدية": "companies",
  "عقود أخرى تمثل الشركة": "journal",
};

/** The company's own papers: licence, extract, articles, owner ID, beneficiaries, signature, bank, and every contract. */
export default async function CompanyFilePage({ searchParams }: PageProps<"/company-file">) {
  const ctx = await requirePerm("documents", "view");
  const sp = await searchParams;
  const { t, date } = await getI18n();
  if (ctx.companies.length === 0) redirect("/?denied=1");
  const company = ctx.companies.find((c) => c.id === sp.c) ?? ctx.companies[0];
  const supabase = await createClient();
  const { data } = await supabase
    .from("documents")
    .select("id, doc_type, doc_no, expiry_date, file_path, file_name, notes, created_at")
    .eq("entity_type", "company")
    .eq("entity_id", company.id)
    .order("created_at", { ascending: false });
  const docs = (data ?? []) as Doc[];
  const urls = await signedUrls(supabase, docs.map((d) => d.file_path ?? "").filter(Boolean));
  const byType = new Map<string, Doc[]>();
  for (const d of docs) (byType.get(d.doc_type) ?? byType.set(d.doc_type, []).get(d.doc_type)!).push(d);
  const types = DOC_TYPES.company.filter((x) => !COMPANY_LEGACY_DOCS.includes(x) || byType.has(x));

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const soon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 60).toISOString().slice(0, 10);
  const latestExpiry = (ty: string) => (byType.get(ty) ?? []).map((d) => d.expiry_date).filter(Boolean).sort().pop() ?? null;
  const state = (ty: string) => {
    if (!byType.get(ty)?.length) return COMPANY_REQUIRED_DOCS.includes(ty) ? "missing" : "none";
    const e = latestExpiry(ty);
    if (e && e < todayIso) return "expired";
    if (e && e <= soon) return "soon";
    return "ok";
  };
  const STATE: Record<string, { label: string; cls: string; ring: string }> = {
    ok: { label: t("مكتمل"), cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", ring: "#059669" },
    soon: { label: t("ينتهي قريباً"), cls: "bg-amber-50 text-amber-700 ring-amber-200", ring: "#f59e0b" },
    expired: { label: t("منتهي"), cls: "bg-rose-50 text-rose-700 ring-rose-200", ring: "#e11d48" },
    missing: { label: t("ناقص"), cls: "bg-rose-50 text-rose-700 ring-rose-200", ring: "#e11d48" },
    none: { label: t("اختياري"), cls: "bg-slate-100 text-slate-500 ring-slate-200", ring: "#cbd5e1" },
  };
  const done = COMPANY_REQUIRED_DOCS.filter((ty) => ["ok", "soon"].includes(state(ty))).length;
  const pct = Math.round((done / COMPANY_REQUIRED_DOCS.length) * 100);
  const alerts = types.filter((ty) => ["expired", "soon"].includes(state(ty)));
  const back = "/company-file";
  const canAdd = ctx.can("documents", "create");
  const canDel = ctx.can("documents", "delete");
  const isImg = (n: string | null) => !!n && /\.(png|jpe?g|webp|gif|heic)$/i.test(n);

  return (
    <div>
      <PageHeader
        module="hr"
        icon="companies"
        title={`${t("مستندات الشركة")}: ${company.name}`}
        subtitle={t("الرخصة والمستخرج وعقد التأسيس واعتماد التوقيع والبنك وكل العقود، مع تنبيه قبل الانتهاء")}
        actions={
          ctx.companies.length > 1 ? (
            <form className="flex gap-2">
              <select name="c" defaultValue={company.id} className="h-10 rounded-xl border border-white/30 bg-white px-3 text-sm text-slate-800">
                {ctx.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <button className={btnSecondaryCls}>{t("عرض")}</button>
            </form>
          ) : undefined
        }
      />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <section className="card rise p-6">
          <h2 className="mb-3 text-[16px] font-bold text-slate-800">{t("ما يحتاج انتباهك")}</h2>
          {alerts.length === 0 && COMPANY_REQUIRED_DOCS.every((ty) => state(ty) !== "missing") ? (
            <p className="text-sm text-emerald-700">{t("كل المستندات الأساسية موجودة وسارية.")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {alerts.map((ty) => (
                <li key={ty} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
                  <span className="font-semibold text-slate-800">{t(ty)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ${STATE[state(ty)].cls}`}>
                    {STATE[state(ty)].label} · {date(latestExpiry(ty)!)}
                  </span>
                </li>
              ))}
              {COMPANY_REQUIRED_DOCS.filter((ty) => state(ty) === "missing").map((ty) => (
                <li key={ty} className="flex items-center justify-between gap-3 rounded-xl bg-rose-50/60 px-3 py-2">
                  <span className="font-semibold text-slate-800">{t(ty)}</span>
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11.5px] font-semibold text-rose-700 ring-1 ring-rose-200">{t("ناقص")}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-slate-500">{t("أضف تاريخ الانتهاء عند رفع أي مستند ليصلك تنبيه بالإيميل قبل انتهائه.")}</p>
        </section>
        <section className="card rise flex flex-col items-center justify-center p-6 text-center">
          <div className="grid h-36 w-36 place-items-center rounded-full" style={{ background: `conic-gradient(${pct === 100 ? "#059669" : "#c026d3"} ${pct * 3.6}deg, rgb(148 163 184 / 0.2) 0deg)` }}>
            <div className="grid h-28 w-28 place-items-center rounded-full bg-white shadow-inner">
              <div>
                <div className="num text-3xl font-extrabold text-slate-900">{pct}%</div>
                <div className="text-[11px] text-slate-500">{t("اكتمال الملف")}</div>
              </div>
            </div>
          </div>
          <div className="mt-4 text-sm text-slate-600">{done} {t("من")} {COMPANY_REQUIRED_DOCS.length} {t("من الأوراق الأساسية")}</div>
        </section>
      </div>

      <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-2">
        {types.map((ty) => {
          const st = STATE[state(ty)];
          const list = byType.get(ty) ?? [];
          return (
            <section key={ty} className="card relative flex flex-col overflow-hidden p-5 break-inside-avoid">
              <div aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: st.ring }} />
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-md" style={{ background: "linear-gradient(135deg, #a78bfa, #6d28d9)" }}>
                  <Icon name={ICON_FOR[ty] ?? "documents"} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold leading-snug text-slate-900">
                    {t(ty)}
                    {COMPANY_REQUIRED_DOCS.includes(ty) && <span className="ms-1 text-rose-500">*</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                    <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${st.cls}`}>{st.label}</span>
                    {list.length > 0 && <span className="text-slate-500">{list.length} {t("ملف")}</span>}
                    {latestExpiry(ty) && <span className="text-slate-500">· {t("ينتهي")} {date(latestExpiry(ty)!)}</span>}
                  </div>
                </div>
              </div>
              {list.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {list.map((d) => {
                    const url = d.file_path ? urls.get(d.file_path) : null;
                    return (
                      <li key={d.id} className="flex items-center gap-3 rounded-xl bg-slate-50 p-2">
                        {url && isImg(d.file_name) ? (
                          <a href={url} target="_blank" rel="noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="" className="h-12 w-12 rounded-lg object-cover ring-1 ring-slate-200" />
                          </a>
                        ) : (
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-white text-slate-400 ring-1 ring-slate-200"><Icon name="documents" className="h-5 w-5" /></span>
                        )}
                        <div className="min-w-0 flex-1 text-[12.5px] leading-tight">
                          {url ? (
                            <a href={url} target="_blank" rel="noreferrer" className="block truncate font-semibold text-brand hover:underline">{d.file_name ?? t("فتح")}</a>
                          ) : (
                            <span className="block truncate font-semibold text-slate-700">{d.doc_no ?? t("بدون ملف")}</span>
                          )}
                          <span className="text-slate-500">
                            {d.doc_no ? `${t("رقم")} ${d.doc_no} · ` : ""}
                            {d.expiry_date ? `${t("ينتهي")} ${date(d.expiry_date)}` : date(d.created_at.slice(0, 10))}
                            {d.notes ? ` · ${d.notes}` : ""}
                          </span>
                        </div>
                        {canDel && (
                          <form action={deleteDocument} className="print:hidden">
                            <input type="hidden" name="id" value={d.id} />
                            <input type="hidden" name="back" value={back} />
                            <button className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" title={t("حذف")} aria-label={t("حذف")}>
                              <Icon name="close" className="h-4 w-4" />
                            </button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {canAdd && (
                <details className="mt-auto pt-4 print:hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-violet-400 hover:text-violet-700">
                    <Icon name="upload" className="h-4 w-4" /> {list.length ? t("إضافة ملف آخر") : t("رفع المستند")}
                  </summary>
                  <form action={addDocument} className="mt-3 space-y-2.5">
                    <input type="hidden" name="entity_type" value="company" />
                    <input type="hidden" name="entity_id" value={company.id} />
                    <input type="hidden" name="company_id" value={company.id} />
                    <input type="hidden" name="back" value={back} />
                    <input type="hidden" name="doc_type" value={ty} />
                    <input name="file" type="file" multiple accept="image/*,application/pdf,.doc,.docx" className="block w-full text-sm" />
                    <div className="grid grid-cols-2 gap-2">
                      <input name="doc_no" placeholder={t("رقم المستند")} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
                      <input name="expiry_date" type="date" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" aria-label={t("تاريخ الانتهاء")} title={t("تاريخ الانتهاء")} />
                    </div>
                    <input name="notes" placeholder={t("ملاحظات (مثلاً: الطرف الآخر في العقد)")} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" />
                    <SubmitButton className="h-10 w-full rounded-xl bg-violet-700 text-sm font-semibold text-white">{t("حفظ في ملف الشركة")}</SubmitButton>
                  </form>
                </details>
              )}
            </section>
          );
        })}
      </div>
      <p className="mt-6 text-center text-sm text-slate-500">
        <Link href={`/companies/${company.id}`} className="text-brand hover:underline">{t("بيانات الشركة")}</Link>
      </p>
    </div>
  );
}
