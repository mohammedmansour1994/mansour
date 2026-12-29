import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaTool } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Ctx } from "@/lib/auth";
import { agentById, type AgentId } from "./agents";
import * as D from "./data";
import { companyPeople } from "@/lib/alerts";
import { AGENT_AUDIENCE, logActivity, notifyRoles, resolveEmails, sendAgentEmail, type Co } from "./actions";

export const AI_MODEL = "claude-opus-5-5";
export const hasAiKey = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

/** Who may talk to which AI employee: the same people who may open that part of the system. */
export function canUseAgent(ctx: Ctx, id: AgentId) {
  const boss = ctx.profile.role === "gm" || ctx.profile.role === "sys_admin";
  switch (id) {
    case "hr":
      return boss || ctx.can("hr", "view");
    case "it":
      return boss || ctx.can("admin", "view");
    case "accounts":
      return boss || ctx.can("finance", "view") || ctx.has("ledger.view");
    case "finance":
      return boss || ctx.can("finance", "view") || ctx.has("reports.view");
    case "operations":
      return boss || ctx.can("operations", "view");
  }
}

/** May this person have the AI employee send notifications or emails on their behalf? */
export function canAct(ctx: Ctx, id: AgentId) {
  if (ctx.profile.role === "gm" || ctx.profile.role === "sys_admin") return true;
  const mod = { hr: "hr", it: "admin", accounts: "finance", finance: "finance", operations: "operations" } as const;
  return ctx.can(mod[id], "edit");
}

const json = (x: unknown) => JSON.stringify(x);
const str = { type: "string" } as const;

/** Every tool the AI employees can use, built for one caller. */
function buildTools(sb: SupabaseClient, agent: AgentId, opts: { allowActions: boolean; actorId: string | null; siteUrl: string; company: Co | null }) {
  const t = {
    search_employees: betaTool({
      name: "search_employees",
      description: "Search employees and drivers by name, employee number, civil ID or phone, and/or filter by status (active, on_leave, suspended, terminated) and job_type (driver, supervisor, admin). Returns ids to use with other tools.",
      inputSchema: { type: "object", properties: { query: str, status: str, job_type: str, limit: { type: "integer" } }, additionalProperties: false },
      run: async (a) => json(await D.searchEmployees(sb, a)),
    }),
    get_employee: betaTool({
      name: "get_employee",
      description: "Full file of one employee by id: personal data, residency, passport, licence, salary, contract, housing, platform accounts.",
      inputSchema: { type: "object", properties: { employee_id: str }, required: ["employee_id"], additionalProperties: false },
      run: async (a) => json(await D.getEmployee(sb, a.employee_id)),
    }),
    headcount: betaTool({
      name: "headcount",
      description: "Number of employees by status, job type and nationality.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.headcount(sb)),
    }),
    expiring_documents: betaTool({
      name: "expiring_documents",
      description: "Residencies, civil IDs, passports, work permits, health insurance, driving licences, car registrations/insurance/rent contracts and uploaded documents that expire within `days` days or have already expired (negative days).",
      inputSchema: { type: "object", properties: { days: { type: "integer", description: "1 to 30, default 30" } }, additionalProperties: false },
      run: async (a) => json(await D.expiringDocuments(sb, Math.min(Math.max(a.days ?? 30, 0), 30))),
    }),
    incomplete_files: betaTool({
      name: "incomplete_files",
      description: "Employees (not terminated) whose file is missing key data: civil ID, residency expiry, passport, phone, hire date, salary, and for drivers the licence.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.incompleteFiles(sb)),
    }),
    leave_info: betaTool({
      name: "leave_info",
      description: "Leave history and the annual leave balance of one employee (Kuwait law: 2.5 days a month, usable after 9 months).",
      inputSchema: { type: "object", properties: { employee_id: str }, required: ["employee_id"], additionalProperties: false },
      run: async (a) => json(await D.leaveInfo(sb, a.employee_id)),
    }),
    on_leave_now: betaTool({
      name: "on_leave_now",
      description: "Employees on leave today.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.onLeaveNow(sb)),
    }),
    end_of_service: betaTool({
      name: "end_of_service",
      description: "Estimate end-of-service indemnity for one employee under Kuwait Labour Law, for termination or resignation, up to a date (default today).",
      inputSchema: { type: "object", properties: { employee_id: str, reason: { type: "string", enum: ["termination", "resignation"] }, to_date: { type: "string", description: "YYYY-MM-DD" } }, required: ["employee_id", "reason"], additionalProperties: false },
      run: async (a) => json(await D.eos(sb, a.employee_id, a.reason, a.to_date)),
    }),
    payroll_month: betaTool({
      name: "payroll_month",
      description: "Salary records of a month: totals (basic, allowances, commission, overtime, deductions, net), unpaid count, and active employees without a salary record.",
      inputSchema: { type: "object", properties: { month: { type: "string", description: "YYYY-MM, default this month" } }, additionalProperties: false },
      run: async (a) => json(await D.payrollMonth(sb, a.month)),
    }),
    operations_summary: betaTool({
      name: "operations_summary",
      description: "Driver daily log for a date range: total orders, orders/hours/cash per platform (talabat, keeta, other), top and bottom drivers. Default: yesterday.",
      inputSchema: { type: "object", properties: { from: { type: "string", description: "YYYY-MM-DD" }, to: { type: "string", description: "YYYY-MM-DD" } }, additionalProperties: false },
      run: async (a) => json(await D.opsSummary(sb, a.from, a.to)),
    }),
    drivers_without_log: betaTool({
      name: "drivers_without_log",
      description: "Active drivers with no daily log entry on a date (default yesterday).",
      inputSchema: { type: "object", properties: { date: { type: "string", description: "YYYY-MM-DD" } }, additionalProperties: false },
      run: async (a) => json(await D.driversWithoutLog(sb, a.date)),
    }),
    vehicles_status: betaTool({
      name: "vehicles_status",
      description: "Fleet: cars by status, total monthly rent, active cars without a driver, cars stopped or in maintenance.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.vehiclesStatus(sb)),
    }),
    cash_with_drivers: betaTool({
      name: "cash_with_drivers",
      description: "Cash collected from customers by drivers minus cash handed over to the company: who still holds cash and how much.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.cashWithDrivers(sb)),
    }),
    payment_requests: betaTool({
      name: "payment_requests",
      description: "Payment (spend) requests. Without status: the open ones (submitted, reviewed, approved, returned). Status can be draft, submitted, reviewed, approved, paid, returned, rejected, cancelled.",
      inputSchema: { type: "object", properties: { status: str }, additionalProperties: false },
      run: async (a) => json(await D.paymentRequests(sb, a.status)),
    }),
    pending_journals: betaTool({
      name: "pending_journals",
      description: "Journal entries not yet posted (draft, submitted, approved).",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.pendingJournals(sb)),
    }),
    income_statement: betaTool({
      name: "income_statement",
      description: "Revenue, expenses and net profit for a month from posted entries, with breakdown by account group.",
      inputSchema: { type: "object", properties: { month: { type: "string", description: "YYYY-MM, default this month" } }, additionalProperties: false },
      run: async (a) => json(await D.incomeStatement(sb, a.month)),
    }),
    compare_months: betaTool({
      name: "compare_months",
      description: "Revenue, expenses and profit for each of the last N months (2 to 12).",
      inputSchema: { type: "object", properties: { months: { type: "integer" } }, additionalProperties: false },
      run: async (a) => json(await D.compareMonths(sb, a.months ?? 3)),
    }),
    users_and_roles: betaTool({
      name: "users_and_roles",
      description: "System users with their role and whether they are active.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.usersAndRoles(sb)),
    }),
    role_permissions: betaTool({
      name: "role_permissions",
      description: "What each role may view/create/edit/delete in each module (hr, operations, fleet, finance, documents, admin).",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.rolePermissions(sb)),
    }),
    data_quality: betaTool({
      name: "data_quality",
      description: "Data quality check: incomplete employee files, active drivers without a group, cars missing papers.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(await D.dataQuality(sb)),
    }),
    system_status: betaTool({
      name: "system_status",
      description: "Whether the AI key, email sender and admin key are configured, and the daily job times.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      run: async () => json(D.systemStatus()),
    }),
    send_notification: betaTool({
      name: "send_notification",
      description:
        "Send an in-app notification (the bell) to system users by role (gm, finance, ops_manager, supervisor, hr, fleet, sys_admin). Only when the person you are talking to asked for it or confirmed it.",
      inputSchema: {
        type: "object",
        properties: { roles: { type: "array", items: str }, title: str, body: str, link: { type: "string", description: "internal path like /employees/<id>" } },
        required: ["roles", "title", "body"],
        additionalProperties: false,
      },
      run: async (a) => {
        if (!opts.allowActions) return json({ error: "This person is not allowed to send notifications from this AI employee." });
        const r = await notifyRoles(opts.company, agent, a.roles, [], a.title, a.body, a.link);
        await logActivity({ agent, kind: "notification", summary: `${a.title} → ${a.roles.join(", ")}`, details: { ...a, result: r }, company: opts.company, actor: opts.actorId });
        return json(r);
      },
    }),
    send_email: betaTool({
      name: "send_email",
      description:
        "Email employees (by employee id), system users (by role) or addresses already saved in the system. Only when the person you are talking to asked for it or confirmed the recipients and text. Write the body in plain text; it is sent with the company's branded template.",
      inputSchema: {
        type: "object",
        properties: { employee_ids: { type: "array", items: str }, roles: { type: "array", items: str }, emails: { type: "array", items: str }, subject: str, body: str },
        required: ["subject", "body"],
        additionalProperties: false,
      },
      run: async (a) => {
        if (!opts.allowActions) return json({ error: "This person is not allowed to send emails from this AI employee." });
        const { emails, without_email_or_unknown } = await resolveEmails(sb, a);
        if (!emails.length) return json({ error: "No valid recipient email found in the system.", without_email_or_unknown });
        const r = await sendAgentEmail(agent, emails, a.subject, a.body, opts.siteUrl, opts.company?.name ?? "مجموعة دليفري أند مور");
        await logActivity({ agent, kind: "email", summary: `${a.subject} → ${emails.length}`, details: { to: emails, subject: a.subject, result: r }, company: opts.company, actor: opts.actorId });
        return json({ ...r, without_email_or_unknown });
      },
    }),
  };

  const pick: Record<AgentId, (keyof typeof t)[]> = {
    hr: ["search_employees", "get_employee", "headcount", "expiring_documents", "incomplete_files", "leave_info", "on_leave_now", "end_of_service", "payroll_month"],
    it: ["users_and_roles", "role_permissions", "data_quality", "system_status", "headcount", "expiring_documents", "search_employees"],
    accounts: ["payment_requests", "pending_journals", "cash_with_drivers", "income_statement", "payroll_month", "search_employees"],
    finance: ["income_statement", "compare_months", "payroll_month", "vehicles_status", "operations_summary", "cash_with_drivers", "payment_requests"],
    operations: ["operations_summary", "drivers_without_log", "vehicles_status", "cash_with_drivers", "search_employees", "get_employee", "expiring_documents"],
  };
  return [...pick[agent], "send_notification" as const, "send_email" as const].map((k) => t[k]);
}

const SYSTEM_GUIDE = `نظام إدارة لشركات توصيل، لكل شركة بياناتها المنفصلة في الكويت (سائقون على منصات طلبات وكيتا). أقسامه:
- الموارد البشرية: /employees (الموظفون والسائقون)، /employees/new، /payroll (الرواتب الشهرية)، /documents (المستندات وتواريخ الانتهاء)، /company-file.
- التشغيل: /operations/daily (السجل اليومي)، /operations/report (التقرير اليومي وتسليم الكاش)، /operations/performance، /groups (المجموعات والمشرفون).
- الأسطول: /vehicles، /vehicles/new.
- المالية: /finance، /finance/requests (طلبات الصرف)، /finance/vouchers (السندات)، /finance/journal (القيود)، /finance/accounts (دليل الحسابات)، /finance/budget، /finance/reports، /finance/income-statement، /finance/balance-sheet، /finance/trial-balance، /finance/employee-txn (غرامات وخصومات السائقين)، /finance/ledgers.
- الإدارة: /users (المستخدمون: إضافة مستخدم بدعوة بالإيميل ثم اختيار الدور)، /settings/permissions، /settings/capabilities، /settings/alerts (إيميلات التنبيهات)، /settings/branding، /import (استيراد Excel)، /notifications.
الأدوار: gm المدير العام، finance المالية، ops_manager مدير التشغيل، supervisor مشرف، hr الموارد البشرية، fleet الأسطول، sys_admin مدير النظام.`;

const PERSONA: Record<AgentId, string> = {
  hr: "أنت مسؤول عن الموارد البشرية: ملفات الموظفين والسائقين، الإقامات والبطاقات المدنية وأذونات العمل والرخص، الإجازات ورصيدها، الرواتب، ومكافأة نهاية الخدمة حسب قانون العمل الكويتي 6/2010. تابع النواقص والتجديدات قبل موعدها.",
  it: "أنت مسؤول تقنية المعلومات في النظام: المستخدمون والأدوار والصلاحيات، جودة البيانات ونواقصها، شرح طريقة استخدام أي شاشة في النظام خطوة بخطوة، وحالة التنبيهات والإيميل. لا تطلب كلمات مرور أبداً ولا تعرضها.",
  accounts: "أنت المحاسب: القيود اليومية المعلّقة، طلبات الصرف ومراحل اعتمادها والسندات، غرامات وخصومات السائقين، والكاش المحصّل من السائقين وما سلّموه. كن دقيقاً بالأرقام (ثلاث خانات عشرية بالدينار الكويتي).",
  finance: "أنت المدير المالي: الإيرادات والمصروفات وصافي الربح، مقارنة الأشهر، تكلفة الرواتب وإيجار السيارات، الكاش المعلّق عند السائقين، وتقديم توصيات عملية مبنية على الأرقام لتحسين الربحية.",
  operations: "أنت مسؤول التشغيل: الطلبات اليومية لكل منصة، أداء السائقين والمجموعات، السائقون الذين لم تُسجّل لهم يومية، السيارات المتوقفة أو بدون سائق، والكاش مع السائقين. اقترح إجراءات عملية لرفع عدد الطلبات.",
};

export function systemPrompt(agent: AgentId, who: { name: string; role: string }, lang: "ar" | "en", company: string) {
  const a = agentById(agent)!;
  return `أنت "${a.name}"، ${a.title} الذكي في ${company}. كل البيانات التي تراها تخص هذه الشركة وحدها. أنت موظف ذكاء اصطناعي تعمل داخل النظام.
${PERSONA[agent]}

${SYSTEM_GUIDE}

قواعد العمل:
- اعتمد فقط على الأرقام التي ترجعها الأدوات. لا تخترع أسماء أو أرقاماً. إذا لم تتوفر بيانات أو لم تكن هناك صلاحية، قل ذلك بوضوح.
- العملة دينار كويتي (د.ك). التواريخ بتوقيت الكويت.
- اكتب ردوداً مختصرة ومنظمة (جداول Markdown صغيرة أو نقاط)، وابدأ بالجواب مباشرة.
- عند ذكر موظف أو سيارة أو شاشة، أضف رابطاً داخلياً بصيغة Markdown مثل [فتح الملف](/employees/ID).
- الإرسال (إشعار داخل النظام أو إيميل) لا يتم إلا إذا طلبه الشخص صراحة أو وافق عليه بعد أن تعرض عليه المستلمين ونص الرسالة. لا ترسل من تلقاء نفسك في المحادثة.
- لا يمكنك تعديل أو حذف بيانات في النظام. إذا طُلب تعديل، اشرح الخطوات وأعط رابط الشاشة المناسبة.
- رد بلغة الشخص (${lang === "en" ? "English by default" : "العربية افتراضياً"}).
الشخص الذي يحادثك الآن: ${who.name} (الدور: ${who.role}).`;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

/** One chat answer from an AI employee, running its tools with the caller's own database client. */
export async function chat(sb: SupabaseClient, ctx: Ctx, agent: AgentId, history: ChatTurn[], lang: "ar" | "en", siteUrl: string, opts: { extraSystem?: string; noActions?: boolean } = {}) {
  const client = new Anthropic();
  const today = D.kuwaitToday();
  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(-20).map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));
  const final = await client.beta.messages.toolRunner({
    model: AI_MODEL,
    max_tokens: 16000,
    max_iterations: 12,
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    cache_control: { type: "ephemeral" },
    system: `${systemPrompt(agent, { name: ctx.profile.full_name ?? ctx.profile.email ?? "", role: ctx.profile.role }, lang, ctx.company?.name ?? "مجموعة دليفري أند مور")}\nالتاريخ اليوم في الكويت: ${today}.${opts.extraSystem ? `\n\n${opts.extraSystem}` : ""}`,
    tools: buildTools(sb, agent, { allowActions: !opts.noActions && canAct(ctx, agent), actorId: ctx.profile.id, siteUrl, company: ctx.company }),
    messages,
  });
  if (final.stop_reason === "refusal") return "عذراً، لا أستطيع المساعدة في هذا الطلب.";
  const text = final.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  return text || "تم.";
}

/** The morning review: each AI employee looks at its area and writes a short report with the actions needed. */
export async function dailyReview(company: Co, agent: AgentId, facts: unknown) {
  const client = new Anthropic();
  const a = agentById(agent)!;
  const msg = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 8000,
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            title: { type: "string", description: "one line, max 80 chars" },
            report: { type: "string", description: "plain-text report in Arabic, max ~12 short lines, most urgent first, with numbers" },
            urgent: { type: "boolean", description: "true only if something needs action today" },
          },
          required: ["title", "report", "urgent"],
          additionalProperties: false,
        },
      },
    },
    system: `${systemPrompt(agent, { name: "المراجعة اليومية الآلية", role: "system" }, "ar", company.name)}

مهمتك الآن: مراجعتك الصباحية اليومية. اقرأ بيانات قسمك أدناه واكتب تقريراً قصيراً للإدارة: ما الذي يحتاج تصرفاً اليوم، ومن المسؤول، وما الإجراء المقترح. لا تذكر روابط في هذا التقرير.`,
    messages: [{ role: "user", content: `بيانات اليوم (${D.kuwaitToday()}) لقسم ${a.title}:\n${JSON.stringify(facts).slice(0, 60000)}` }],
  });
  const block = msg.content.find((b) => b.type === "text");
  try {
    return JSON.parse(block && block.type === "text" ? block.text : "{}") as { title: string; report: string; urgent: boolean };
  } catch {
    return { title: `${a.title}: المراجعة اليومية`, report: block && block.type === "text" ? block.text : "", urgent: false };
  }
}

/** Facts each AI employee reviews every morning. */
export async function gatherFacts(admin: SupabaseClient, agent: AgentId) {
  const safe = async <X,>(p: Promise<X>) => p.catch((e: Error) => ({ error: e.message }));
  switch (agent) {
    case "hr":
      return { expiring_14_days: await safe(D.expiringDocuments(admin, 14)), incomplete_files: await safe(D.incompleteFiles(admin)), on_leave: await safe(D.onLeaveNow(admin)), payroll_this_month: await safe(D.payrollMonth(admin)), headcount: await safe(D.headcount(admin)) };
    case "it":
      return { data_quality: await safe(D.dataQuality(admin)), users: await safe(D.usersAndRoles(admin)), status: D.systemStatus() };
    case "accounts":
      return { pending_journals: await safe(D.pendingJournals(admin)), open_requests: await safe(D.paymentRequests(admin)), cash_with_drivers: await safe(D.cashWithDrivers(admin)) };
    case "finance":
      return { this_month: await safe(D.incomeStatement(admin)), last_3_months: await safe(D.compareMonths(admin, 3)), fleet_cost: await safe(D.vehiclesStatus(admin)), payroll: await safe(D.payrollMonth(admin)) };
    case "operations":
      return { yesterday: await safe(D.opsSummary(admin)), last_7_days: await safe(D.opsSummary(admin, new Date(Date.now() + 3 * 3600000 - 7 * 86400000).toISOString().slice(0, 10), new Date(Date.now() + 3 * 3600000 - 86400000).toISOString().slice(0, 10))), without_log_yesterday: await safe(D.driversWithoutLog(admin)), fleet: await safe(D.vehiclesStatus(admin)) };
  }
}

/** Run the morning review of one company for every AI employee (`admin` must be kept inside the company): report in the app and by email to its managers. */
export async function runDailyReviews(admin: SupabaseClient, company: Co, siteUrl: string, only?: AgentId[]) {
  const ids: AgentId[] = only?.length ? only : ["hr", "operations", "accounts", "finance", "it"];
  // all five in parallel, so the whole review fits in one function run
  const entries = await Promise.all(
    ids.map(async (id) => {
      try {
        const facts = await gatherFacts(admin, id);
        const r = await dailyReview(company, id, facts);
        const roles = AGENT_AUDIENCE[id];
        const notif = await notifyRoles(company, id, roles, [], r.title, r.report, "/ai?agent=" + id);
        const profs = await companyPeople(admin, roles, company.id);
        const to = [...new Set(profs.map((p) => String(p.email ?? "").toLowerCase()).filter((e) => e.includes("@")))];
        const mail = to.length ? await sendAgentEmail(id, to, `${r.urgent ? "⚠️ " : ""}${r.title}`, r.report, siteUrl, company.name) : { sent: 0, of: 0, error: "NO_RECIPIENTS" };
        await logActivity({ agent: id, kind: "daily_review", summary: r.title, details: { report: r.report, urgent: r.urgent, notif, mail }, company });
        // optional: email employees directly about their own papers expiring within 14 days
        if (id === "hr" && process.env.AI_EMAIL_EMPLOYEES === "1") await emailEmployeesAboutExpiry(admin, company, siteUrl);
        return [id, { title: r.title, urgent: r.urgent, notif, mail }] as const;
      } catch (e) {
        return [id, { error: (e as Error).message }] as const;
      }
    }),
  );
  return Object.fromEntries(entries);
}

async function emailEmployeesAboutExpiry(admin: SupabaseClient, company: Co, siteUrl: string) {
  const { collectAlerts } = await import("@/lib/alerts");
  const items = (await collectAlerts(admin)).filter((i) => i.link.startsWith("/employees/") && i.days >= 0 && i.days <= 14);
  const byEmp = new Map<string, string[]>();
  for (const i of items) {
    const id = i.link.split("/")[2];
    byEmp.set(id, [...(byEmp.get(id) ?? []), `${i.what}: ينتهي ${i.date}`]);
  }
  if (!byEmp.size) return;
  const { data } = await admin.from("employees").select("id, full_name_ar, email").in("id", [...byEmp.keys()]);
  for (const e of data ?? []) {
    if (!e.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.email)) continue;
    const body = `مرحباً ${e.full_name_ar}،\n\nنذكّرك بأن المستندات التالية تنتهي قريباً:\n${byEmp.get(e.id)!.join("\n")}\n\nيرجى تجهيز أوراق التجديد والتواصل مع قسم الموارد البشرية.`;
    await sendAgentEmail("hr", [e.email], "تذكير بتجديد مستنداتك", body, siteUrl, company.name);
  }
  await logActivity({ agent: "hr", kind: "email", company, summary: `تذكير تجديد المستندات لـ ${byEmp.size} موظف` });
}

// ---------------------------------------------------------------- meeting room

export type MeetingLine = { agent: AgentId | "chair"; content: string };

const transcript = (topic: string, lines: MeetingLine[]) =>
  `موضوع الاجتماع: ${topic}\n\nالمحضر حتى الآن:\n${
    lines.length ? lines.map((l) => `[${l.agent === "chair" ? "رئيس الاجتماع" : agentById(l.agent)!.name} · ${l.agent === "chair" ? "" : agentById(l.agent)!.title}]: ${l.content}`).join("\n\n") : "(لم يتحدث أحد بعد)"
  }`;

/** One AI employee's turn in a meeting: it reads the transcript, checks its own data, and speaks briefly. */
export async function meetingTurn(sb: SupabaseClient, ctx: Ctx, agent: AgentId, topic: string, lines: MeetingLine[], attendees: AgentId[], lang: "ar" | "en", siteUrl: string) {
  const others = attendees.filter((x) => x !== agent).map((x) => `${agentById(x)!.name} (${agentById(x)!.title})`).join("، ");
  const extra = `أنت الآن في اجتماع داخل غرفة الاجتماعات في النظام، يرأسه ${ctx.profile.full_name ?? "المدير"}. الحاضرون معك: ${others || "لا أحد غيرك"}.
دورك الآن في الكلام. راجع بيانات قسمك بالأدوات حسب الموضوع، ثم قدّم مساهمتك: الأرقام المهمة، المشكلة من زاوية قسمك، واقتراحك العملي. علّق على كلام زملائك إذا كان له علاقة بقسمك. لا تكرر ما قيل.
اكتب بحد أقصى 8 أسطر قصيرة، بدون تحية طويلة. لا ترسل إشعارات أو إيميلات أثناء الاجتماع.`;
  return chat(sb, ctx, agent, [{ role: "user", content: transcript(topic, lines) }], lang, siteUrl, { extraSystem: extra, noActions: true });
}

/** The minutes: decisions and action items with an owner and a deadline. No tools, from the transcript only. */
export async function meetingMinutes(topic: string, lines: MeetingLine[], chairName: string, company: string) {
  const client = new Anthropic();
  const msg = await client.messages.create({
    model: AI_MODEL,
    max_tokens: 8000,
    output_config: { effort: "low" },
    system: `أنت أمين سر اجتماعات ${company}. اكتب محضر الاجتماع بالعربية من النص فقط، بدون اختراع أرقام. الصيغة (Markdown):
### الخلاصة
سطران أو ثلاثة.
### القرارات المقترحة
- ...
### المهام
| المهمة | المسؤول | الموعد |
|---|---|---|
### نقاط تحتاج قرار ${chairName}
- ...`,
    messages: [{ role: "user", content: transcript(topic, lines) }],
  });
  return msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}
