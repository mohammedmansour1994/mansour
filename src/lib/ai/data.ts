import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collectAlerts } from "@/lib/alerts";
import { endOfService, leaveBalance, LEAVE_TYPES, type EosReason } from "@/lib/hr";
import { accountTotals, loadGl, sumType, byGroup } from "@/lib/gl";

/**
 * What the AI employees read. Every function takes a Supabase client: in a chat it is the
 * signed-in person's client, so row-level security keeps each person to what they may see;
 * in the daily review it is the admin client.
 */

type Sb = SupabaseClient;
const DAY = 86400000;
export const kuwaitToday = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const monthOf = (ym?: string | null) => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym ?? "") ?? /^(\d{4})-(\d{2})/.exec(kuwaitToday())!;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const p = (n: number) => String(n).padStart(2, "0");
  return { ym: `${y}-${p(mo)}`, from: `${y}-${p(mo)}-01`, to: `${y}-${p(mo)}-${p(last)}` };
};
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const err = (e: { message: string } | null) => {
  if (e) throw new Error(e.message);
};

// ---------------------------------------------------------------- HR

export async function searchEmployees(sb: Sb, a: { query?: string; status?: string; job_type?: string; limit?: number }) {
  let q = sb
    .from("employees")
    .select("id, employee_no, full_name_ar, full_name_en, job_type, job_title, status, nationality, phone, email, hire_date, basic_salary, group_id")
    .order("full_name_ar")
    .limit(Math.min(a.limit ?? 50, 200));
  if (a.status) q = q.eq("status", a.status);
  if (a.job_type) q = q.eq("job_type", a.job_type);
  if (a.query?.trim()) {
    const s = a.query.trim().replace(/[%,()]/g, " ");
    q = q.or(`full_name_ar.ilike.%${s}%,full_name_en.ilike.%${s}%,employee_no.ilike.%${s}%,civil_id.ilike.%${s}%,phone.ilike.%${s}%`);
  }
  const { data, error } = await q;
  err(error);
  return { count: data?.length ?? 0, employees: data ?? [] };
}

export async function getEmployee(sb: Sb, id: string) {
  const { data, error } = await sb.from("employees").select("*").eq("id", id).maybeSingle();
  err(error);
  if (!data) return { error: "not found or no permission" };
  const { iban, ...rest } = data as Record<string, unknown>;
  return { ...rest, iban: iban ? `****${String(iban).slice(-4)}` : null, link: `/employees/${id}/file` };
}

export async function headcount(sb: Sb) {
  const { data, error } = await sb.from("employees").select("status, job_type, nationality, company_id").limit(20000);
  err(error);
  const by = (k: "status" | "job_type" | "nationality") => {
    const m: Record<string, number> = {};
    for (const e of data ?? []) m[(e[k] as string) || "—"] = (m[(e[k] as string) || "—"] ?? 0) + 1;
    return m;
  };
  return { total: data?.length ?? 0, by_status: by("status"), by_job_type: by("job_type"), by_nationality: by("nationality") };
}

export async function expiringDocuments(sb: Sb, days = 30) {
  const all = await collectAlerts(sb, true);
  const items = all.filter((i) => i.days <= days);
  return { within_days: days, count: items.length, expired: items.filter((i) => i.days < 0).length, items: items.slice(0, 150) };
}

export async function incompleteFiles(sb: Sb) {
  const { data, error } = await sb
    .from("employees")
    .select("id, full_name_ar, employee_no, job_type, civil_id, residency_expiry, passport_no, phone, hire_date, basic_salary, license_no, license_expiry")
    .neq("status", "terminated")
    .limit(20000);
  err(error);
  const need: [string, string][] = [
    ["civil_id", "الرقم المدني"],
    ["residency_expiry", "انتهاء الإقامة"],
    ["passport_no", "رقم الجواز"],
    ["phone", "الهاتف"],
    ["hire_date", "تاريخ التعيين"],
    ["basic_salary", "الراتب الأساسي"],
  ];
  const out: { who: string; missing: string[]; link: string }[] = [];
  for (const e of (data ?? []) as Record<string, unknown>[]) {
    const missing = need.filter(([f]) => e[f] == null || e[f] === "").map(([, l]) => l);
    if (e.job_type === "driver") for (const [f, l] of [["license_no", "رقم الرخصة"], ["license_expiry", "انتهاء الرخصة"]] as const) if (!e[f]) missing.push(l);
    if (missing.length) out.push({ who: `${e.full_name_ar}${e.employee_no ? ` (${e.employee_no})` : ""}`, missing, link: `/employees/${e.id}` });
  }
  return { employees_checked: data?.length ?? 0, incomplete: out.length, items: out.slice(0, 150) };
}

export async function leaveInfo(sb: Sb, employeeId: string) {
  const [{ data: e, error }, { data: leaves }] = await Promise.all([
    sb.from("employees").select("id, full_name_ar, hire_date, leave_opening_days, status").eq("id", employeeId).maybeSingle(),
    sb.from("leaves").select("leave_type, start_date, end_date, days, notes").eq("employee_id", employeeId).order("start_date", { ascending: false }).limit(100),
  ]);
  err(error);
  if (!e) return { error: "not found or no permission" };
  const taken = (leaves ?? []).filter((l) => l.leave_type === "annual").reduce((s, l) => s + Number(l.days), 0);
  return {
    employee: e.full_name_ar,
    balance: leaveBalance(e.hire_date, kuwaitToday(), Number(e.leave_opening_days ?? 0), taken),
    leaves: (leaves ?? []).map((l) => ({ ...l, type: LEAVE_TYPES[l.leave_type] ?? l.leave_type })),
  };
}

export async function onLeaveNow(sb: Sb) {
  const today = kuwaitToday();
  const { data, error } = await sb.from("leaves").select("employee_id, leave_type, start_date, end_date, days, employees(full_name_ar)").lte("start_date", today).gte("end_date", today).limit(500);
  err(error);
  return { date: today, count: data?.length ?? 0, items: data ?? [] };
}

export async function eos(sb: Sb, employeeId: string, reason: EosReason, toDate?: string) {
  const { data: e, error } = await sb.from("employees").select("full_name_ar, hire_date, basic_salary, allowances").eq("id", employeeId).maybeSingle();
  err(error);
  if (!e) return { error: "not found or no permission" };
  if (!e.hire_date || !e.basic_salary) return { error: "missing hire_date or basic_salary in the employee file" };
  const monthly = Number(e.basic_salary);
  return { employee: e.full_name_ar, hire_date: e.hire_date, to: toDate || kuwaitToday(), monthly_basic: monthly, reason, ...endOfService(monthly, e.hire_date, toDate || kuwaitToday(), reason), note: "estimate under Kuwait Labour Law 6/2010, on basic salary" };
}

export async function payrollMonth(sb: Sb, ym?: string) {
  const m = monthOf(ym);
  const [{ data: rows, error }, { data: emps }] = await Promise.all([
    sb.from("salary_months").select("employee_id, basic, allowances, commission, overtime, deductions, net, paid_on, employees(full_name_ar)").eq("month", m.from).limit(20000),
    sb.from("employees").select("id, full_name_ar, employee_no").in("status", ["active", "on_leave"]).limit(20000),
  ]);
  err(error);
  const have = new Set((rows ?? []).map((r) => r.employee_id));
  const missing = (emps ?? []).filter((e) => !have.has(e.id));
  const sum = (k: string) => r3((rows ?? []).reduce((s, r) => s + Number((r as Record<string, unknown>)[k] ?? 0), 0));
  return {
    month: m.ym,
    records: rows?.length ?? 0,
    totals: { basic: sum("basic"), allowances: sum("allowances"), commission: sum("commission"), overtime: sum("overtime"), deductions: sum("deductions"), net: sum("net") },
    unpaid: (rows ?? []).filter((r) => !r.paid_on).length,
    active_without_record: missing.length,
    without_record_sample: missing.slice(0, 60).map((e) => `${e.full_name_ar}${e.employee_no ? ` (${e.employee_no})` : ""}`),
  };
}

// ---------------------------------------------------------------- operations

export async function opsSummary(sb: Sb, from?: string, to?: string) {
  const today = kuwaitToday();
  const f = from || addDays(today, -1);
  const t = to || f;
  const { data, error } = await sb
    .from("driver_daily")
    .select("employee_id, work_date, platform, orders, hours, cash_collected, employees!driver_daily_employee_id_fkey(full_name_ar, employee_no)")
    .gte("work_date", f)
    .lte("work_date", t)
    .limit(50000);
  err(error);
  const rows = data ?? [];
  const byPlatform: Record<string, { orders: number; hours: number; cash: number; drivers: number }> = {};
  const drv = new Map<string, { name: string; orders: number; hours: number; days: Set<string> }>();
  for (const r of rows) {
    const p = (byPlatform[r.platform] ??= { orders: 0, hours: 0, cash: 0, drivers: 0 });
    p.orders += r.orders;
    p.hours += Number(r.hours);
    p.cash += Number(r.cash_collected);
    const emp = r.employees as unknown as { full_name_ar: string; employee_no: string | null } | null;
    const d = drv.get(r.employee_id) ?? { name: emp ? `${emp.full_name_ar}${emp.employee_no ? ` (${emp.employee_no})` : ""}` : r.employee_id, orders: 0, hours: 0, days: new Set<string>() };
    d.orders += r.orders;
    d.hours += Number(r.hours);
    d.days.add(r.work_date);
    drv.set(r.employee_id, d);
  }
  for (const p of Object.keys(byPlatform)) byPlatform[p].drivers = new Set(rows.filter((r) => r.platform === p).map((r) => r.employee_id)).size;
  const ranked = [...drv.values()].map((d) => ({ name: d.name, orders: d.orders, hours: r3(d.hours), days: d.days.size, per_day: r3(d.orders / Math.max(1, d.days.size)) })).sort((a, b) => b.orders - a.orders);
  const total = rows.reduce((s, r) => s + r.orders, 0);
  return { from: f, to: t, total_orders: total, drivers_worked: drv.size, by_platform: byPlatform, top: ranked.slice(0, 10), bottom: ranked.slice(-10).reverse() };
}

export async function driversWithoutLog(sb: Sb, date?: string) {
  const d = date || addDays(kuwaitToday(), -1);
  const [{ data: drivers, error }, { data: logs }] = await Promise.all([
    sb.from("employees").select("id, full_name_ar, employee_no, group_id").eq("job_type", "driver").eq("status", "active").limit(20000),
    sb.from("driver_daily").select("employee_id").eq("work_date", d).limit(50000),
  ]);
  err(error);
  const have = new Set((logs ?? []).map((l) => l.employee_id));
  const missing = (drivers ?? []).filter((x) => !have.has(x.id));
  return { date: d, active_drivers: drivers?.length ?? 0, logged: have.size, without_log: missing.length, items: missing.slice(0, 150).map((x) => `${x.full_name_ar}${x.employee_no ? ` (${x.employee_no})` : ""}`) };
}

export async function vehiclesStatus(sb: Sb) {
  const { data, error } = await sb.from("vehicles").select("id, plate_no, make, model, status, ownership, monthly_rent, current_driver_id").limit(20000);
  err(error);
  const v = data ?? [];
  const by: Record<string, number> = {};
  for (const x of v) by[x.status] = (by[x.status] ?? 0) + 1;
  const idle = v.filter((x) => x.status === "active" && !x.current_driver_id);
  const stopped = v.filter((x) => x.status === "maintenance" || x.status === "stopped");
  return {
    total: v.length,
    by_status: by,
    monthly_rent_total: r3(v.filter((x) => x.status !== "returned").reduce((s, x) => s + Number(x.monthly_rent ?? 0), 0)),
    active_without_driver: idle.map((x) => ({ plate: x.plate_no, link: `/vehicles/${x.id}` })).slice(0, 100),
    stopped_or_maintenance: stopped.map((x) => ({ plate: x.plate_no, status: x.status, link: `/vehicles/${x.id}` })).slice(0, 100),
  };
}

export async function cashWithDrivers(sb: Sb) {
  const [{ data: col, error }, { data: hand }] = await Promise.all([
    sb.from("driver_daily").select("employee_id, cash_collected").gt("cash_collected", 0).limit(100000),
    sb.from("cash_handovers").select("employee_id, amount").limit(100000),
  ]);
  err(error);
  const m = new Map<string, number>();
  for (const r of col ?? []) m.set(r.employee_id, (m.get(r.employee_id) ?? 0) + Number(r.cash_collected));
  for (const r of hand ?? []) m.set(r.employee_id, (m.get(r.employee_id) ?? 0) - Number(r.amount));
  const owing = [...m.entries()].filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1]);
  const ids = owing.slice(0, 100).map(([id]) => id);
  const { data: names } = ids.length ? await sb.from("employees").select("id, full_name_ar, employee_no").in("id", ids) : { data: [] };
  const nm = new Map((names ?? []).map((n) => [n.id, `${n.full_name_ar}${n.employee_no ? ` (${n.employee_no})` : ""}`]));
  return { drivers_holding_cash: owing.length, total_held: r3(owing.reduce((s, [, v]) => s + v, 0)), items: owing.slice(0, 100).map(([id, v]) => ({ driver: nm.get(id) ?? id, amount: r3(v) })) };
}

// ---------------------------------------------------------------- accounts & finance

export async function paymentRequests(sb: Sb, status?: string) {
  let q = sb.from("payment_requests").select("id, req_no, request_date, needed_by, priority, payee_name, amount, description, status").order("request_date", { ascending: false }).limit(150);
  q = status ? q.eq("status", status) : q.in("status", ["submitted", "reviewed", "approved", "returned"]);
  const { data, error } = await q;
  err(error);
  return { count: data?.length ?? 0, total: r3((data ?? []).reduce((s, r) => s + Number(r.amount), 0)), items: (data ?? []).map((r) => ({ ...r, link: `/finance/requests/${r.id}` })) };
}

export async function pendingJournals(sb: Sb) {
  const { data, error } = await sb.from("journal_entries").select("id, entry_no, entry_date, description, source, status, total, created_at").in("status", ["draft", "submitted", "approved"]).order("entry_date").limit(150);
  err(error);
  return { count: data?.length ?? 0, items: data ?? [] };
}

export async function incomeStatement(sb: Sb, ym?: string) {
  const m = monthOf(ym);
  const [gl, totals] = await Promise.all([loadGl(sb), accountTotals(sb, null, m.from, m.to)]);
  const revenue = sumType(gl, totals, "revenue");
  const expense = sumType(gl, totals, "expense");
  const groups = (type: "revenue" | "expense") =>
    byGroup(gl, totals, type)
      .filter((g) => Math.abs(g.value) > 0.0005)
      .map((g) => ({ group: g.acc.name_ar, amount: r3(g.value) }));
  return { month: m.ym, revenue: r3(revenue), expense: r3(expense), net_profit: r3(revenue - expense), revenue_by_group: groups("revenue"), expense_by_group: groups("expense"), note: "posted journal entries only" };
}

export async function compareMonths(sb: Sb, months = 3) {
  const n = Math.min(Math.max(months, 2), 12);
  const t = kuwaitToday();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(Number(t.slice(0, 4)), Number(t.slice(5, 7)) - 1 - i, 1));
    const ym = d.toISOString().slice(0, 7);
    const s = await incomeStatement(sb, ym);
    out.push({ month: ym, revenue: s.revenue, expense: s.expense, net_profit: s.net_profit });
  }
  return { months: out };
}

// ---------------------------------------------------------------- IT

export async function usersAndRoles(sb: Sb) {
  const { data, error } = await sb.from("profiles").select("full_name, email, role, is_active, created_at").order("created_at").limit(1000);
  err(error);
  return { count: data?.length ?? 0, users: data ?? [] };
}

export async function rolePermissions(sb: Sb) {
  const { data, error } = await sb.from("role_permissions").select("role, module, can_view, can_create, can_edit, can_delete").order("role");
  err(error);
  return { permissions: data ?? [] };
}

export async function dataQuality(sb: Sb) {
  const [files, veh, { count: emps }, { count: noCompanyGroup }] = await Promise.all([
    incompleteFiles(sb),
    sb.from("vehicles").select("id, plate_no, registration_expiry, insurance_expiry, chassis_no").neq("status", "returned").limit(20000),
    sb.from("employees").select("id", { count: "exact", head: true }),
    sb.from("employees").select("id", { count: "exact", head: true }).eq("job_type", "driver").eq("status", "active").is("group_id", null),
  ]);
  const vm = (veh.data ?? []).filter((v) => !v.registration_expiry || !v.insurance_expiry || !v.chassis_no);
  return {
    employees_total: emps ?? 0,
    employees_incomplete: files.incomplete,
    employees_incomplete_sample: files.items.slice(0, 20),
    active_drivers_without_group: noCompanyGroup ?? 0,
    vehicles_missing_papers: vm.length,
    vehicles_missing_sample: vm.slice(0, 20).map((v) => v.plate_no),
  };
}

export function systemStatus() {
  return {
    ai_key: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    email_sender_configured: Boolean(process.env.RESEND_API_KEY?.trim()),
    email_from: process.env.ALERT_FROM?.trim() || "(default Resend test sender: only delivers to the Resend account owner)",
    admin_key: Boolean(process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    daily_jobs: "expiry alerts 08:00 and AI employees review 08:30 Kuwait time, every day",
    employee_emails_enabled: process.env.AI_EMAIL_EMPLOYEES === "1",
  };
}
