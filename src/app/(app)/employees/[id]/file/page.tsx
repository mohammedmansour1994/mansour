import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { signedUrls } from "@/lib/storage";
import { addDocument, deleteDocument } from "@/lib/document-actions";
import { DOC_TYPES, EMP_STATUS_LABELS, JOB_TYPE_LABELS, REQUIRED_DOCS } from "@/lib/labels";
import { Badge, PageHeader, btnSecondaryCls } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { PrintButton } from "@/components/PrintButton";
import { SubmitButton } from "@/components/SubmitButton";

type Doc = {
  id: string;
  doc_type: string;
  doc_no: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  file_path: string | null;
  file_name: string | null;
  notes: string | null;
  created_at: string;
};

const ICON_FOR: Record<string, string> = {
  "إقامة / بطاقة مدنية": "users",
  "جواز سفر": "documents",
  "إذن عمل": "post",
  "ضمان صحي": "ok",
  "فحص طبي": "ok",
  "بطاقة بلدية": "companies",
  "إصدار الليسن": "vehicles",
  "إصدار استمارة": "receipt",
  "بطاقة بترول": "money",
  "رخصة قيادة (ليسن)": "vehicles",
  "اختبار تراي": "route",
  "عقد عمل": "journal",
  "عقد العمل مع المنصة (طلبات / كيتا)": "party",
  "شهادة حسن سير وسلوك": "permissions",
  "إقرار استلام سيارة": "vehicles",
  "إقرار عهدة": "wallet",
  "إنذار / جزاء": "fine",
  "بطاقة بنكية / IBAN": "money",
  "شهادة دراسية / خبرة": "sparkle",
  "صورة شخصية": "camera",
};

/** The complete paper file of one driver or employee: every document type, what is missing, and the files themselves. */
export default async function EmployeeFilePage({ params }: PageProps<"/employees/[id]/file">) {
  const ctx = await requirePerm("hr", "view");
  const { t, date } = await getI18n();
  const { id } = await params;
  const supabase = await createClient();
  const { data: emp } = await supabase
    .from("employees")
    .select("*, companies(name), driver_groups!employees_group_fk(name, platform)")
    .eq("id", id)
    .maybeSingle();
  if (!emp) return <RecordElsewhere table="employees" id={id} back={`/employees/${id}/file`} />;

  const canDocs = ctx.can("documents", "view");
  const [{ data: docsRaw }, { data: vehicle }] = await Promise.all([
    canDocs
      ? supabase.from("documents").select("*").eq("entity_type", "employee").eq("entity_id", id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as Doc[] }),
    supabase.from("vehicles").select("plate_no, make, model").eq("current_driver_id", id).maybeSingle(),
  ]);
  const docs = (docsRaw ?? []) as Doc[];
  const urls = await signedUrls(supabase, [...docs.map((d) => d.file_path ?? ""), emp.photo_path ?? ""].filter(Boolean));
  const photo = emp.photo_path ? urls.get(emp.photo_path) : null;

  const isDriver = emp.job_type === "driver";
  const required = REQUIRED_DOCS[isDriver ? "driver" : "staff"];
  const types = DOC_TYPES.employee.filter((x) => isDriver || !["رخصة قيادة (ليسن)", "اختبار تراي", "إقرار استلام سيارة", "بطاقة بلدية", "إصدار الليسن", "إصدار استمارة", "بطاقة بترول"].includes(x));
  // cards have two sides: remind to photograph both
  const TWO_SIDED = new Set(["إقامة / بطاقة مدنية", "رخصة قيادة (ليسن)", "بطاقة بلدية", "بطاقة بنكية / IBAN", "بطاقة بترول"]);
  const byType = new Map<string, Doc[]>();
  for (const d of docs) (byType.get(d.doc_type) ?? byType.set(d.doc_type, []).get(d.doc_type)!).push(d);
  // a personal photo on the profile counts as that paper
  const hasType = (ty: string) => (byType.get(ty)?.length ?? 0) > 0 || (ty === "صورة شخصية" && !!emp.photo_path);

  const todayIso = new Date().toISOString().slice(0, 10);
  const now = new Date();
  const soon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30).toISOString().slice(0, 10);
  const latestExpiry = (ty: string) =>
    (byType.get(ty) ?? []).map((d) => d.expiry_date).filter(Boolean).sort().pop() ?? null;
  const state = (ty: string) => {
    if (!hasType(ty)) return required.includes(ty) ? "missing" : "none";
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
  const done = required.filter((ty) => ["ok", "soon"].includes(state(ty))).length;
  const pct = Math.round((done / required.length) * 100);
  const back = `/employees/${id}/file`;
  const canAdd = ctx.can("documents", "create");
  const canDel = ctx.can("documents", "delete");
  const isImg = (n: string | null) => !!n && /\.(png|jpe?g|webp|gif|heic)$/i.test(n);

  // where the driver works: their platform accounts, or the platform of their group
  const gPlat = String((emp.driver_groups as { name: string; platform?: string | null } | null)?.platform ?? "");
  const workplace = [
    ...(emp.talabat_account || /طلبات|talabat/i.test(gPlat) ? [t("طلبات")] : []),
    ...(emp.keeta_account || /كيتا|keeta/i.test(gPlat) ? [t("كيتا")] : []),
    ...(emp.other_platform_account ? [t("منصة أخرى")] : []),
  ];
  const info: [string, string | null | undefined][] = [
    [t("الرقم الوظيفي"), emp.employee_no],
    [t("الشركة"), (emp.companies as { name: string } | null)?.name],
    [t("المجموعة"), (emp.driver_groups as { name: string } | null)?.name],
    [t("الجنسية"), emp.nationality],
    [t("رقم الهاتف"), emp.phone],
    [t("الرقم المدني"), emp.civil_id],
    [t("رقم الجواز"), emp.passport_no],
    [t("رقم رخصة القيادة (الليسن)"), emp.license_no],
    [t("مكان العمل"), workplace.length ? workplace.join(" + ") : null],
    [t("رقم الحساب في طلبات"), emp.talabat_account],
    [t("رقم الحساب في كيتا"), emp.keeta_account],
    [t("السيارة المستلمة"), vehicle ? `${vehicle.plate_no} · ${vehicle.make ?? ""} ${vehicle.model ?? ""}` : null],
    [t("تاريخ التعيين"), emp.hire_date ? date(emp.hire_date) : null],
    [t("البنك"), emp.bank_name],
    [t("رقم الآيبان"), emp.iban],
    [t("الراتب الأساسي (د.ك)"), emp.basic_salary != null ? String(emp.basic_salary) : null],
  ];

  return (
    <div>
      <PageHeader
        module="hr"
        icon="documents"
        title={`${isDriver ? t("ملف السائق") : t("ملف الموظف")}: ${emp.full_name_ar}`}
        subtitle={t("كل الأوراق والعقود في مكان واحد، مع ما ينقص وما ينتهي قريباً")}
        actions={
          <>
            <Link href={`/employees/${id}`} className={btnSecondaryCls}>
              <Icon name="employees" className="h-4 w-4" /> {t("البيانات الشخصية")}
            </Link>
            <Link href={`/employees/${id}/payroll`} className={btnSecondaryCls}>
              <Icon name="wallet" className="h-4 w-4" /> {t("الرواتب والإجازات ونهاية الخدمة")}
            </Link>
            <PrintButton label={t("طباعة الملف")} />
          </>
        }
      />

      {/* Identity card + completeness */}
      <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_300px] print:grid-cols-[1fr_200px]">
        <section className="card rise p-6">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            <Avatar name={emp.full_name_ar} src={photo ?? undefined} size={104} className="shadow-lg" />
            <div className="min-w-0 flex-1 text-center sm:text-start">
              <div className="text-[22px] font-extrabold text-slate-900">{emp.full_name_ar}</div>
              {emp.full_name_en && <div className="text-sm text-slate-500" dir="ltr">{emp.full_name_en}</div>}
              <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
                <Badge tone="violet">{t(JOB_TYPE_LABELS[emp.job_type])}</Badge>
                <Badge tone={emp.status === "active" ? "green" : "amber"}>{t(EMP_STATUS_LABELS[emp.status])}</Badge>
              </div>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-2.5 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
            {info.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-slate-500">{k}</dt>
                <dd className="text-end font-semibold text-slate-800">{v || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card rise flex flex-col items-center justify-center p-6 text-center">
          <div
            className="grid h-36 w-36 place-items-center rounded-full"
            style={{ background: `conic-gradient(${pct === 100 ? "#059669" : "#6366f1"} ${pct * 3.6}deg, rgb(148 163 184 / 0.2) 0deg)` }}
          >
            <div className="grid h-28 w-28 place-items-center rounded-full bg-white shadow-inner">
              <div>
                <div className="num text-3xl font-extrabold text-slate-900">{pct}%</div>
                <div className="text-[11px] text-slate-500">{t("اكتمال الملف")}</div>
              </div>
            </div>
          </div>
          <div className="mt-4 text-sm text-slate-600">
            {done} / {required.length} {t("من الأوراق الأساسية")}
          </div>
          {required.some((ty) => state(ty) === "missing") && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {required
                .filter((ty) => state(ty) === "missing")
                .map((ty) => (
                  <span key={ty} className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-rose-700 ring-1 ring-rose-200">{t(ty)}</span>
                ))}
            </div>
          )}
        </section>
      </div>

      {!canDocs ? (
        <p className="card p-6 text-sm text-slate-500">{t("لا تملك صلاحية عرض المستندات.")}</p>
      ) : (
        <div className="stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3 print:grid-cols-2">
          {types.map((ty) => {
            const st = STATE[state(ty)];
            const list = byType.get(ty) ?? [];
            return (
              <section key={ty} className="card group relative flex flex-col overflow-hidden p-5 break-inside-avoid">
                <div aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: st.ring }} />
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-md" style={{ background: `linear-gradient(135deg, #f0abfc, #c026d3)` }}>
                    <Icon name={ICON_FOR[ty] ?? "documents"} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold leading-snug text-slate-900">
                      {t(ty)}
                      {required.includes(ty) && <span className="ms-1 text-rose-500">*</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                      <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${st.cls}`}>{st.label}</span>
                      {list.length > 0 && <span className="text-slate-500">{list.length} {t("ملف")}</span>}
                      {latestExpiry(ty) && <span className="text-slate-500">· {t("ينتهي")} {date(latestExpiry(ty)!)}</span>}
                    </div>
                  </div>
                </div>

                {TWO_SIDED.has(ty) && list.length < 2 && (
                  <p className="mt-3 rounded-lg bg-fuchsia-50 px-3 py-1.5 text-[11.5px] text-fuchsia-700 print:hidden">{t("ارفع صورة الوجه الأمامي والخلفي للبطاقة")}</p>
                )}
                {(list.length > 0 || (ty === "صورة شخصية" && photo)) && (
                  <ul className="mt-4 space-y-2">
                    {ty === "صورة شخصية" && photo && list.length === 0 && (
                      <li className="flex items-center gap-3 rounded-xl bg-slate-50 p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={photo} alt="" className="h-12 w-12 rounded-lg object-cover" />
                        <span className="text-sm text-slate-600">{t("الصورة الشخصية في الملف")}</span>
                      </li>
                    )}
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
                            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-white text-slate-400 ring-1 ring-slate-200">
                              <Icon name="documents" className="h-5 w-5" />
                            </span>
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
                    <summary className="flex cursor-pointer list-none items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-fuchsia-400 hover:text-fuchsia-700">
                      <Icon name="upload" className="h-4 w-4" /> {list.length ? t("إضافة ملف آخر") : t("رفع الورقة")}
                    </summary>
                    <form action={addDocument} className="mt-3 space-y-2.5">
                      <input type="hidden" name="entity_type" value="employee" />
                      <input type="hidden" name="entity_id" value={id} />
                      <input type="hidden" name="company_id" value={emp.company_id} />
                      <input type="hidden" name="back" value={back} />
                      <input type="hidden" name="doc_type" value={ty} />
                      <input name="file" type="file" multiple accept="image/*,application/pdf,.doc,.docx" className="block w-full text-sm" />
                      <div className="grid grid-cols-2 gap-2">
                        <input name="doc_no" placeholder={t("رقم المستند")} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" />
                        <label className="relative">
                          <input name="expiry_date" type="date" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" aria-label={t("تاريخ الانتهاء")} title={t("تاريخ الانتهاء")} />
                        </label>
                      </div>
                      <SubmitButton className="h-10 w-full rounded-xl bg-brand text-sm font-semibold text-white">{t("حفظ في ملف السائق")}</SubmitButton>
                    </form>
                  </details>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
