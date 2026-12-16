import Link from "next/link";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { canImport, isKind, KINDS, type ImportKind } from "@/lib/import";
import { PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { ImportClient } from "./ImportClient";

const COLUMNS: Record<ImportKind, string[]> = {
  employees: ["full_name_ar", "employee_no", "job_type", "status", "company_id", "phone", "group_id", "talabat_account", "keeta_account"],
  manpower: ["civil_id", "full_name_ar", "nationality", "job_title", "hire_date", "work_permit_expiry", "basic_salary"],
  vehicles: ["plate_no", "vehicle_type", "make", "model", "year", "status", "ownership", "company_id", "registration_expiry"],
};

export default async function ImportPage({ searchParams }: PageProps<"/import">) {
  const ctx = await getCtx();
  const { t } = await getI18n();
  const sp = await searchParams;
  const kinds = (Object.keys(KINDS) as ImportKind[]).filter((k) => canImport(ctx, k));
  if (kinds.length === 0) redirect("/?denied=1");
  const kind: ImportKind = isKind(sp.kind) && kinds.includes(sp.kind) ? sp.kind : kinds[0];
  const fields = KINDS[kind].sections.flatMap((s) => s.fields);
  const columns = COLUMNS[kind].map((n) => ({ name: n, label: t(fields.find((f) => f.name === n)?.label ?? n) }));

  return (
    <div>
      <PageHeader
        module="admin"
        icon="sheet"
        title={t("استيراد من Excel")}
        subtitle={t("حمّل القالب، املأه، ثم ارفعه. نعرض لك البيانات قبل الحفظ.")}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {kinds.map((k) => (
          <Link
            key={k}
            href={`/import?kind=${k}`}
            className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition ${
              k === kind ? "bg-ink text-white shadow-lg" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            <Icon name={k === "vehicles" ? "vehicles" : k === "manpower" ? "documents" : "employees"} className="h-4 w-4" /> {t(KINDS[k].title)}
          </Link>
        ))}
      </div>
      <ImportClient
        key={kind}
        kind={kind}
        pdf={kind === "manpower"}
        companies={ctx.companies.map((c) => ({ id: c.id, name: c.name }))}
        columns={columns}
        labels={{
          step1: t("حمّل قالب Excel"),
          step1d: t("ملف جاهز فيه الأعمدة الصحيحة وقوائم للاختيار ومثال."),
          download: t("تحميل القالب"),
          step2: t("ارفع الملف بعد تعبئته"),
          step2d: t("يُقرأ الملف ولا يُحفظ شيء قبل موافقتك."),
          company: t("الشركة (لكل الصفوف التي لم تُحدد شركتها)"),
          fromSheet: t("من عمود الشركة في الملف"),
          file: t("اضغط لاختيار ملف ‎.xlsx"),
          read: t("قراءة الملف ومعاينة البيانات"),
          reading: t("جارٍ القراءة…"),
          step3: t("راجع البيانات قبل الحفظ"),
          rows: t("صفوف"),
          new: t("جديد"),
          update: t("تحديث"),
          errors: t("أخطاء"),
          line: t("الصف"),
          status: t("الحالة"),
          problems: t("الملاحظات"),
          save: t("حفظ في النظام"),
          saving: t("جارٍ الحفظ…"),
          unknown: t("أعمدة لم نتعرف عليها وسيتم تجاهلها"),
          missing: t("أعمدة مطلوبة غير موجودة في الملف"),
          doneTitle: t("تم الاستيراد"),
          inserted: t("سجل جديد"),
          updated: t("سجل تم تحديثه"),
          failed: t("لم يُحفظ"),
          again: t("استيراد ملف آخر"),
          onlyGood: t("سيتم حفظ الصفوف السليمة فقط. صحّح الأخطاء في الملف وارفعه مرة أخرى."),
          nothing: t("لا توجد صفوف سليمة للحفظ."),
          pdfStep: t("ارفع كشف العمالة"),
          pdfStepD: t("ارفع ملف PDF كما نزل من موقع الهيئة العامة للقوى العاملة، أو ملف Excel بنفس الأعمدة. نطابق العمال بالرقم المدني: الموجود يُحدَّث والجديد يُضاف."),
          pdfFile: t("اضغط لاختيار كشف العمالة (PDF أو Excel)"),
          notInSheet: t("موظفون نشطون في النظام غير موجودين في كشف العمالة"),
        }}
      />
    </div>
  );
}
