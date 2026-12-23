// Labels for the spend cycle (requests, vouchers, parties). Arabic text is the i18n key.
import type { Tone } from "@/components/ui";
import type { Ctx } from "@/lib/auth";

export const REQ_STATUS: Record<string, { label: string; tone: Tone; step: number }> = {
  draft: { label: "مسودة", tone: "slate", step: 0 },
  submitted: { label: "بانتظار المراجعة", tone: "amber", step: 1 },
  reviewed: { label: "بانتظار الاعتماد", tone: "blue", step: 2 },
  approved: { label: "معتمد، بانتظار الصرف", tone: "violet", step: 3 },
  paid: { label: "مصروف", tone: "green", step: 4 },
  returned: { label: "أُعيد للتعديل", tone: "amber", step: 0 },
  rejected: { label: "مرفوض", tone: "red", step: -1 },
  cancelled: { label: "ملغى", tone: "slate", step: -1 },
};

export const REQ_STEPS = ["تقديم الطلب", "مراجعة المالية", "الاعتماد", "سند الصرف", "الترحيل"];

export const REQ_EVENTS: Record<string, { label: string; icon: string; color: string }> = {
  submitted: { label: "أُرسل الطلب", icon: "send", color: "bg-amber-500" },
  reviewed: { label: "راجعته الإدارة المالية", icon: "ok", color: "bg-sky-600" },
  returned: { label: "أُعيد للتعديل", icon: "undo", color: "bg-amber-600" },
  rejected: { label: "رُفض", icon: "bad", color: "bg-rose-600" },
  approved: { label: "اعتُمد", icon: "ok", color: "bg-indigo-600" },
  final_approved: { label: "الاعتماد النهائي (المدير العام)", icon: "ok", color: "bg-violet-600" },
  ready_for_payment: { label: "جاهز للصرف", icon: "wallet", color: "bg-violet-500" },
  paid: { label: "صُرف وأُصدر السند", icon: "post", color: "bg-emerald-600" },
  cancelled: { label: "ألغاه مقدم الطلب", icon: "close", color: "bg-slate-500" },
  voucher_cancelled: { label: "أُلغي سند الصرف", icon: "undo", color: "bg-rose-500" },
};

export const PAY_METHODS: Record<string, string> = {
  cash: "نقداً",
  bank_transfer: "تحويل بنكي",
  cheque: "شيك",
  knet: "كي نت",
  other: "أخرى",
};

/** `card` is set by the system when the money comes from a payment card, so it is not offered as a choice. */
export const METHOD_LABELS: Record<string, string> = { ...PAY_METHODS, card: "بطاقة" };

/** Pays without a request or an approval; the database checks the same rule (pays_directly). */
export const paysDirectly = (ctx: Ctx) => ctx.has("voucher.issue") && ctx.can("finance", "create");

export const PAYEE_TYPES: Record<string, string> = {
  employee: "موظف / سائق",
  party: "مورد أو جهة",
  other: "أخرى",
};

export const PARTY_KINDS: Record<string, string> = {
  supplier: "مورد",
  customer: "عميل",
  platform: "منصة توصيل",
  landlord: "مؤجر",
  government: "جهة حكومية",
  other: "أخرى",
};

export const PRIORITY: Record<string, string> = { normal: "عادي", urgent: "عاجل" };

/** Employee sub-ledger transaction types → which account is debited / credited. */
export const EMP_TXN: Record<string, { label: string; dr: string; cr: string; hint: string }> = {
  fine: { label: "غرامة أو مخالفة على السائق", dr: "1147", cr: "4800", hint: "تُسجَّل ديناً على السائق وتُحصَّل لاحقاً أو تُخصم من راتبه" },
  traffic_fine: { label: "مخالفة مرورية دفعتها الشركة عن السائق", dr: "1147", cr: "5930", hint: "تُحمَّل على السائق بدلاً من مصروفات الشركة" },
  damage: { label: "تلفيات أو مفقودات على السائق", dr: "1148", cr: "4800", hint: "" },
  deduction: { label: "خصم من المستحقات (سداد سلفة أو غرامة)", dr: "2120", cr: "1140", hint: "يُخفّض الرواتب المستحقة ويسدّد السلفة" },
  deduct_fine: { label: "خصم غرامة من المستحقات", dr: "2120", cr: "1147", hint: "" },
  custody_settle: { label: "تسوية عهدة بمصروفات (فواتير)", dr: "5999", cr: "1146", hint: "اختر بند المصروف الفعلي بدل «مصروفات أخرى» عند الحاجة" },
  dues: { label: "مستحقات للسائق أو الموظف (حوافز، بدل)", dr: "5103", cr: "2170", hint: "" },
};
