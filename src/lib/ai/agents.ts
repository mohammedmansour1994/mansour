/**
 * The AI employees. Each one owns one area of the company, answers questions about it
 * from the live data (with the signed-in person's own permissions), and every morning
 * reviews its area and sends alerts in the app and by email.
 * This file is safe to import from client components (no secrets, no server code).
 */

export type AgentId = "hr" | "it" | "accounts" | "finance" | "operations";

export type AgentMeta = {
  id: AgentId;
  name: string;
  nameEn: string;
  title: string;
  titleEn: string;
  icon: string;
  c1: string;
  c2: string;
  /** What it does, shown on its card. */
  duties: string[];
  dutiesEn: string[];
  /** Questions people can tap to start. */
  starters: string[];
  startersEn: string[];
};

export const AGENTS: AgentMeta[] = [
  {
    id: "hr",
    name: "ريم",
    nameEn: "Reem",
    title: "موظفة الموارد البشرية",
    titleEn: "HR officer",
    icon: "employees",
    c1: "#f0abfc",
    c2: "#c026d3",
    duties: ["الإقامات والرخص والمستندات", "الإجازات ورصيدها", "الرواتب ومكافأة نهاية الخدمة", "ملفات الموظفين الناقصة"],
    dutiesEn: ["Residencies, licences and papers", "Leave and balances", "Payroll and end of service", "Incomplete employee files"],
    starters: ["مين إقامته أو رخصته تنتهي خلال 30 يوم؟", "كم موظف وسائق عندنا حسب الحالة؟", "مين ما نزل له راتب الشهر الحالي؟", "ملفات الموظفين الناقصة"],
    startersEn: ["Whose residency or licence expires within 30 days?", "Headcount by status", "Who has no salary record this month?", "Incomplete employee files"],
  },
  {
    id: "it",
    name: "طارق",
    nameEn: "Tarek",
    title: "موظف تقنية المعلومات",
    titleEn: "IT officer",
    icon: "it",
    c1: "#7dd3fc",
    c2: "#0369a1",
    duties: ["المستخدمون والصلاحيات", "سلامة البيانات ونواقصها", "شرح استخدام النظام", "حالة التنبيهات والإيميل"],
    dutiesEn: ["Users and permissions", "Data quality", "How to use the system", "Alerts and email status"],
    starters: ["مين المستخدمين وصلاحياتهم؟", "إيش البيانات الناقصة في النظام؟", "كيف أضيف مستخدم جديد؟", "هل الإيميل والتنبيهات شغالة؟"],
    startersEn: ["List users and their roles", "What data is missing in the system?", "How do I add a new user?", "Are email alerts working?"],
  },
  {
    id: "accounts",
    name: "يوسف",
    nameEn: "Youssef",
    title: "المحاسب",
    titleEn: "Accountant",
    icon: "calc",
    c1: "#6ee7b7",
    c2: "#047857",
    duties: ["القيود اليومية المعلّقة", "طلبات الصرف وسنداتها", "غرامات وخصومات السائقين", "الكاش عند السائقين"],
    dutiesEn: ["Pending journal entries", "Payment requests and vouchers", "Driver fines and deductions", "Cash held by drivers"],
    starters: ["إيش القيود المعلّقة؟", "طلبات الصرف اللي تنتظر اعتماد", "مين من السائقين عنده كاش ما سلّمه؟", "ملخص مصروفات هذا الشهر"],
    startersEn: ["Which journal entries are pending?", "Payment requests awaiting approval", "Which drivers still hold cash?", "This month's expenses"],
  },
  {
    id: "finance",
    name: "ليلى",
    nameEn: "Layla",
    title: "المديرة المالية",
    titleEn: "Finance manager",
    icon: "finance",
    c1: "#fcd34d",
    c2: "#b45309",
    duties: ["الإيرادات والمصروفات والربح", "مقارنة الأشهر", "تكلفة الرواتب والإيجارات", "توصيات لتحسين الربحية"],
    dutiesEn: ["Revenue, expenses and profit", "Month-on-month comparison", "Payroll and rent costs", "Advice to improve profit"],
    starters: ["كم الإيراد والمصروف والربح هذا الشهر؟", "قارن آخر 3 أشهر", "كم تكلفة الرواتب وإيجار السيارات؟", "إيش توصياتك لتحسين الربح؟"],
    startersEn: ["Revenue, expenses and profit this month", "Compare the last 3 months", "Payroll and car rent cost", "How can we improve profit?"],
  },
  {
    id: "operations",
    name: "فهد",
    nameEn: "Fahad",
    title: "مسؤول التشغيل",
    titleEn: "Operations officer",
    icon: "route",
    c1: "#fdba74",
    c2: "#c2410c",
    duties: ["الطلبات اليومية لكل منصة", "أداء السائقين والمجموعات", "السائقون بدون سجل يومي", "السيارات المتوقفة والصيانة"],
    dutiesEn: ["Daily orders per platform", "Driver and group performance", "Drivers with no daily log", "Stopped cars and maintenance"],
    starters: ["كم طلب أمس لكل منصة؟", "أفضل وأضعف 5 سائقين هذا الشهر", "مين ما سجّل يومية أمس؟", "السيارات المتوقفة أو بدون سائق"],
    startersEn: ["Yesterday's orders per platform", "Top and bottom 5 drivers this month", "Who has no log yesterday?", "Stopped cars or cars without a driver"],
  },
];

export const agentById = (id: string) => AGENTS.find((a) => a.id === id);
