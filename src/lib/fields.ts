import {
  EMP_STATUS_LABELS,
  JOB_TYPE_LABELS,
  OWNERSHIP_LABELS,
  VEHICLE_STATUS_LABELS,
  VEHICLE_TYPE_LABELS,
} from "./labels";

export type FieldType = "text" | "number" | "date" | "select" | "textarea" | "tel" | "email";

export type Field = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: Record<string, string>; // value -> label (static selects)
  dynamic?: "company" | "group" | "supervisor"; // filled at render time
  span?: 2; // full width
};

export type Section = { title: string; fields: Field[] };

export const EMPLOYEE_SECTIONS: Section[] = [
  {
    title: "البيانات الأساسية",
    fields: [
      { name: "full_name_ar", label: "الاسم الكامل (عربي)", type: "text", required: true },
      { name: "full_name_en", label: "الاسم (إنجليزي)", type: "text" },
      { name: "company_id", label: "الشركة", type: "select", dynamic: "company", required: true },
      { name: "employee_no", label: "الرقم الوظيفي", type: "text" },
      { name: "job_type", label: "نوع الوظيفة", type: "select", options: JOB_TYPE_LABELS, required: true },
      { name: "job_title", label: "المسمى الوظيفي", type: "text" },
      { name: "department", label: "القسم", type: "text" },
      { name: "status", label: "الحالة", type: "select", options: EMP_STATUS_LABELS, required: true },
      { name: "nationality", label: "الجنسية", type: "text" },
      { name: "birth_date", label: "تاريخ الميلاد", type: "date" },
      { name: "marital_status", label: "الحالة الاجتماعية", type: "text" },
    ],
  },
  {
    title: "التواصل",
    fields: [
      { name: "phone", label: "رقم الهاتف", type: "tel" },
      { name: "whatsapp", label: "واتساب", type: "tel" },
      { name: "email", label: "البريد الإلكتروني", type: "email" },
      { name: "emergency_phone", label: "هاتف للطوارئ", type: "tel" },
      { name: "address", label: "العنوان", type: "text", span: 2 },
    ],
  },
  {
    title: "الهوية والإقامة",
    fields: [
      { name: "civil_id", label: "الرقم المدني", type: "text" },
      { name: "civil_id_expiry", label: "انتهاء البطاقة المدنية", type: "date" },
      { name: "residency_expiry", label: "انتهاء الإقامة", type: "date" },
      { name: "passport_no", label: "رقم الجواز", type: "text" },
      { name: "passport_expiry", label: "انتهاء الجواز", type: "date" },
    ],
  },
  {
    title: "التصاريح والرخص",
    fields: [
      { name: "work_permit_no", label: "رقم إذن العمل", type: "text" },
      { name: "work_permit_expiry", label: "انتهاء إذن العمل", type: "date" },
      { name: "health_insurance_expiry", label: "انتهاء الضمان الصحي", type: "date" },
      { name: "medical_exam_date", label: "تاريخ الفحص الطبي", type: "date" },
      { name: "license_no", label: "رقم رخصة القيادة (الليسن)", type: "text" },
      { name: "license_expiry", label: "انتهاء الرخصة", type: "date" },
      { name: "trial_test_result", label: "نتيجة اختبار تراي", type: "text" },
    ],
  },
  {
    title: "التشغيل (للسائقين)",
    fields: [
      { name: "group_id", label: "المجموعة", type: "select", dynamic: "group" },
      { name: "talabat_account", label: "رقم الحساب في طلبات", type: "text" },
      { name: "keeta_account", label: "رقم الحساب في كيتا", type: "text" },
      { name: "other_platform_account", label: "حساب منصة أخرى", type: "text" },
    ],
  },
  {
    title: "الوظيفة والراتب",
    fields: [
      { name: "hire_date", label: "تاريخ التعيين", type: "date" },
      { name: "contract_type", label: "نوع العقد", type: "text" },
      { name: "basic_salary", label: "الراتب الأساسي (د.ك)", type: "number" },
      { name: "per_order_commission", label: "العمولة لكل طلب (د.ك)", type: "number" },
      { name: "allowances", label: "البدلات (د.ك)", type: "number" },
      { name: "bank_name", label: "البنك", type: "text" },
      { name: "iban", label: "رقم الآيبان", type: "text" },
    ],
  },
  {
    title: "السكن وملاحظات",
    fields: [
      { name: "housing", label: "السكن", type: "text" },
      { name: "room_no", label: "رقم الغرفة", type: "text" },
      { name: "notes", label: "ملاحظات", type: "textarea", span: 2 },
    ],
  },
];

export const VEHICLE_SECTIONS: Section[] = [
  {
    title: "بيانات السيارة",
    fields: [
      { name: "plate_no", label: "رقم اللوحة", type: "text", required: true },
      { name: "company_id", label: "الشركة", type: "select", dynamic: "company", required: true },
      { name: "vehicle_type", label: "النوع", type: "select", options: VEHICLE_TYPE_LABELS, required: true },
      { name: "status", label: "الحالة", type: "select", options: VEHICLE_STATUS_LABELS, required: true },
      { name: "make", label: "الماركة", type: "text" },
      { name: "model", label: "الموديل", type: "text" },
      { name: "year", label: "سنة الصنع", type: "number" },
      { name: "color", label: "اللون", type: "text" },
      { name: "chassis_no", label: "رقم الشاصي", type: "text" },
      { name: "current_odometer", label: "قراءة العداد الحالية (كم)", type: "number" },
    ],
  },
  {
    title: "الملكية والإيجار",
    fields: [
      { name: "ownership", label: "الملكية", type: "select", options: OWNERSHIP_LABELS, required: true },
      { name: "rental_company", label: "شركة التأجير", type: "text" },
      { name: "monthly_rent", label: "الإيجار الشهري (د.ك)", type: "number" },
      { name: "rent_start", label: "بداية عقد الإيجار", type: "date" },
      { name: "rent_end", label: "نهاية عقد الإيجار", type: "date" },
    ],
  },
  {
    title: "الاستمارة والتأمين",
    fields: [
      { name: "registration_no", label: "رقم الاستمارة", type: "text" },
      { name: "registration_expiry", label: "انتهاء الاستمارة", type: "date" },
      { name: "insurer", label: "شركة التأمين", type: "text" },
      { name: "insurance_type", label: "نوع التأمين", type: "text" },
      { name: "insurance_expiry", label: "انتهاء التأمين", type: "date" },
      { name: "notes", label: "ملاحظات", type: "textarea", span: 2 },
    ],
  },
];

/** Turn submitted form data into a row, using the field definitions. */
export function rowFromForm(sections: Section[], fd: FormData) {
  const row: Record<string, string | number | null> = {};
  for (const s of sections)
    for (const f of s.fields) {
      const raw = fd.get(f.name);
      const v = typeof raw === "string" ? raw.trim() : "";
      if (v === "") row[f.name] = null;
      else if (f.type === "number") row[f.name] = Number(v);
      else row[f.name] = v;
    }
  return row;
}
