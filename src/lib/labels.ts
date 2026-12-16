// Arabic labels used across the UI.

export const ROLE_LABELS: Record<string, string> = {
  gm: "المدير العام",
  finance: "المدير المالي / المحاسب",
  ops_manager: "مدير التشغيل",
  supervisor: "مشرف (سوبر فايزر)",
  hr: "الموارد البشرية",
  fleet: "مسؤول الأسطول",
  sys_admin: "مدير النظام",
};

export const MODULE_LABELS: Record<string, string> = {
  hr: "الموارد البشرية",
  operations: "التشغيل",
  fleet: "الأسطول",
  finance: "المالية",
  documents: "المستندات",
  admin: "المستخدمون والإعدادات",
};

export const ACTION_LABELS: Record<string, string> = {
  view: "عرض",
  create: "إضافة",
  edit: "تعديل",
  delete: "حذف",
};

export const JOB_TYPE_LABELS: Record<string, string> = {
  driver: "سائق",
  supervisor: "مشرف",
  admin: "إداري",
};

export const EMP_STATUS_LABELS: Record<string, string> = {
  active: "نشط",
  on_leave: "إجازة",
  suspended: "موقوف",
  terminated: "منتهي الخدمة",
};

export const VEHICLE_TYPE_LABELS: Record<string, string> = {
  car: "سيارة",
  motorbike: "دراجة نارية",
  van: "فان",
};

export const OWNERSHIP_LABELS: Record<string, string> = {
  owned: "ملك الشركة",
  rented: "مستأجرة",
};

export const VEHICLE_STATUS_LABELS: Record<string, string> = {
  active: "تعمل",
  maintenance: "في الصيانة",
  stopped: "متوقفة",
  returned: "مُرجعة",
};

export const PHOTO_ANGLE_LABELS: Record<string, string> = {
  front: "أمام",
  back: "خلف",
  left: "الجانب الأيسر",
  right: "الجانب الأيمن",
  interior: "الداخل",
  odometer: "العداد",
  damage: "ضرر",
  other: "أخرى",
};

export const DOC_TYPES: Record<string, string[]> = {
  employee: [
    "إقامة / بطاقة مدنية",
    "رخصة قيادة (ليسن)",
    "بطاقة بلدية",
    "فحص طبي",
    "جواز سفر",
    "اختبار تراي",
    "إصدار الليسن",
    "إصدار استمارة",
    "بطاقة بترول",
    "إذن عمل",
    "ضمان صحي",
    "عقد عمل",
    "عقد العمل مع المنصة (طلبات / كيتا)",
    "شهادة حسن سير وسلوك",
    "إقرار استلام سيارة",
    "إقرار عهدة",
    "إنذار / جزاء",
    "بطاقة بنكية / IBAN",
    "شهادة دراسية / خبرة",
    "صورة شخصية",
    "أخرى",
  ],

  vehicle: ["استمارة مرور", "تأمين", "عقد إيجار", "فاتورة صيانة", "مخالفة", "أخرى"],
  company: ["سجل تجاري", "ترخيص بلدية", "عقد إيجار مكتب", "عقد مع منصة", "أخرى"],
};

export const ENTITY_LABELS: Record<string, string> = {
  employee: "موظف / سائق",
  vehicle: "سيارة",
  company: "شركة",
};

/** Papers every driver's file should hold; staff need the same minus the driving ones. */
export const REQUIRED_DOCS: Record<"driver" | "staff", string[]> = {
  driver: ["إقامة / بطاقة مدنية", "رخصة قيادة (ليسن)", "بطاقة بلدية", "فحص طبي", "جواز سفر", "إذن عمل", "ضمان صحي", "عقد عمل", "صورة شخصية"],
  staff: ["إقامة / بطاقة مدنية", "جواز سفر", "إذن عمل", "ضمان صحي", "عقد عمل", "صورة شخصية"],
};
