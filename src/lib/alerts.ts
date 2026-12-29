import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Daily expiry alerts: residency, licence, work permit and every paper with an
 * expiry date (driver, vehicle, company). An item is announced when it is
 * 30, 14, 7, 3 or 1 days away, on the day itself, and once a week after it expired,
 * so nobody gets the same reminder every day.
 */
export const MILESTONES = [30, 14, 7, 3, 1, 0];

export type AlertItem = { what: string; who: string; date: string; days: number; link: string };

const EMP_FIELDS: [string, string][] = [
  ["residency_expiry", "الإقامة"],
  ["civil_id_expiry", "البطاقة المدنية"],
  ["passport_expiry", "جواز السفر"],
  ["work_permit_expiry", "إذن العمل"],
  ["health_insurance_expiry", "الضمان الصحي"],
  ["license_expiry", "رخصة القيادة (الليسن)"],
];
const VEH_FIELDS: [string, string][] = [
  ["registration_expiry", "استمارة السيارة"],
  ["insurance_expiry", "تأمين السيارة"],
  ["rent_end", "عقد إيجار السيارة"],
];

const DAY = 86400000;
const kuwaitToday = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const daysTo = (d: string, today: string) => Math.round((Date.parse(d) - Date.parse(today)) / DAY);
export const isDue = (days: number) => MILESTONES.includes(days) || (days < 0 && -days % 7 === 0);

/** Everything that hits a reminder day today. Pass `all` to get every item within 30 days (for a test email). */
export async function collectAlerts(supabase: SupabaseClient, all = false): Promise<AlertItem[]> {
  const today = kuwaitToday();
  const limit = new Date(Date.parse(today) + 30 * DAY).toISOString().slice(0, 10);
  const out: AlertItem[] = [];
  const push = (what: string, who: string, date: string, link: string) => {
    const days = daysTo(date, today);
    if (all ? days <= 30 : isDue(days)) out.push({ what, who, date, days, link });
  };

  const [{ data: emps }, { data: vehs }, { data: docs }] = await Promise.all([
    supabase
      .from("employees")
      .select(`id, full_name_ar, employee_no, ${EMP_FIELDS.map((f) => f[0]).join(", ")}`)
      .neq("status", "terminated")
      .or(EMP_FIELDS.map(([f]) => `${f}.lte.${limit}`).join(","))
      .limit(20000),
    supabase
      .from("vehicles")
      .select(`id, plate_no, ${VEH_FIELDS.map((f) => f[0]).join(", ")}`)
      .neq("status", "returned")
      .or(VEH_FIELDS.map(([f]) => `${f}.lte.${limit}`).join(","))
      .limit(20000),
    supabase.from("documents").select("id, doc_type, entity_type, entity_id, expiry_date").lte("expiry_date", limit).limit(20000),
  ]);
  const empName = new Map<string, string>();
  for (const e of (emps ?? []) as unknown as Record<string, string | null>[]) {
    const who = `${e.full_name_ar}${e.employee_no ? ` (${e.employee_no})` : ""}`;
    empName.set(e.id!, who);
    for (const [f, l] of EMP_FIELDS) if (e[f] && e[f]! <= limit) push(l, who, e[f]!, `/employees/${e.id}/file`);
  }
  for (const v of (vehs ?? []) as unknown as Record<string, string | null>[])
    for (const [f, l] of VEH_FIELDS) if (v[f] && v[f]! <= limit) push(l, `سيارة ${v.plate_no}`, v[f]!, `/vehicles/${v.id}`);

  const D = docs ?? [];
  const missingEmp = D.filter((d) => d.entity_type === "employee" && !empName.has(d.entity_id)).map((d) => d.entity_id);
  const missingVeh = D.filter((d) => d.entity_type === "vehicle").map((d) => d.entity_id);
  const missingCo = D.filter((d) => d.entity_type === "company").map((d) => d.entity_id);
  const [{ data: e2 }, { data: v2 }, { data: c2 }] = await Promise.all([
    missingEmp.length ? supabase.from("employees").select("id, full_name_ar, employee_no, status").in("id", [...new Set(missingEmp)]) : Promise.resolve({ data: [] }),
    missingVeh.length ? supabase.from("vehicles").select("id, plate_no").in("id", [...new Set(missingVeh)]) : Promise.resolve({ data: [] }),
    missingCo.length ? supabase.from("companies").select("id, name").in("id", [...new Set(missingCo)]) : Promise.resolve({ data: [] }),
  ]);
  const terminated = new Set<string>();
  for (const e of (e2 ?? []) as { id: string; full_name_ar: string; employee_no: string | null; status: string }[]) {
    empName.set(e.id, `${e.full_name_ar}${e.employee_no ? ` (${e.employee_no})` : ""}`);
    if (e.status === "terminated") terminated.add(e.id);
  }
  const vehName = new Map(((v2 ?? []) as { id: string; plate_no: string }[]).map((v) => [v.id, `سيارة ${v.plate_no}`]));
  const coName = new Map(((c2 ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]));
  for (const d of D) {
    if (!d.expiry_date || terminated.has(d.entity_id)) continue;
    if (d.entity_type === "employee") push(d.doc_type, empName.get(d.entity_id) ?? "موظف", d.expiry_date, `/employees/${d.entity_id}/file`);
    else if (d.entity_type === "vehicle") push(d.doc_type, vehName.get(d.entity_id) ?? "سيارة", d.expiry_date, `/vehicles/${d.entity_id}`);
    else push(d.doc_type, coName.get(d.entity_id) ?? "الشركة", d.expiry_date, "/company-file");
  }
  return out.sort((a, b) => a.days - b.days);
}

/** Active users with one of `roles` who may open the company (the general manager opens all of them). */
export async function companyPeople(supabase: SupabaseClient, roles: string[], companyId: string) {
  const [{ data: people }, { data: links }] = await Promise.all([
    supabase.from("profiles").select("id, email, role").in("role", roles).eq("is_active", true),
    supabase.from("user_companies").select("user_id").eq("company_id", companyId),
  ]);
  const allowed = new Set((links ?? []).map((l) => l.user_id as string));
  return ((people ?? []) as { id: string; email: string | null; role: string }[]).filter((p) => p.role === "gm" || allowed.has(p.id));
}

/** People who receive the alerts: managers and HR in the system, plus the extra addresses saved in settings. */
export async function alertRecipients(supabase: SupabaseClient, companyId: string) {
  const [profiles, { data: extra }] = await Promise.all([
    companyPeople(supabase, ["gm", "hr", "sys_admin"], companyId),
    supabase.from("alert_emails").select("email"),
  ]);
  const emails = new Set<string>();
  for (const p of profiles) if (p.email) emails.add(p.email.toLowerCase());
  for (const e of extra ?? []) emails.add(String(e.email).toLowerCase());
  for (const e of (process.env.ALERT_EMAILS ?? "").split(/[,;\s]+/)) if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) emails.add(e.toLowerCase());
  return { userIds: profiles.map((p) => p.id), emails: [...emails] };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const when = (days: number) => (days < 0 ? `منتهي منذ ${-days} يوم` : days === 0 ? "ينتهي اليوم" : days === 1 ? "ينتهي غداً" : `بعد ${days} يوم`);

export function alertEmail(items: AlertItem[], siteUrl: string, company: string) {
  const expired = items.filter((i) => i.days < 0).length;
  const subject = `${company} · ${items.length} ${items.length === 1 ? "مستند" : "مستندات"} ${expired ? `(${expired} منتهية) ` : ""}تحتاج تجديد`;
  const rows = items
    .map(
      (i) => `<tr>
<td style="padding:10px;border-bottom:1px solid #eef0ff;font-weight:600;color:#0d1033">${esc(i.who)}</td>
<td style="padding:10px;border-bottom:1px solid #eef0ff;color:#334155">${esc(i.what)}</td>
<td style="padding:10px;border-bottom:1px solid #eef0ff;color:#334155;white-space:nowrap">${i.date}</td>
<td style="padding:10px;border-bottom:1px solid #eef0ff;font-weight:700;white-space:nowrap;color:${i.days < 0 ? "#e11d48" : i.days <= 7 ? "#d97706" : "#4338ca"}">${when(i.days)}</td>
<td style="padding:10px;border-bottom:1px solid #eef0ff"><a href="${siteUrl}${i.link}" style="color:#4f46e5">فتح</a></td>
</tr>`,
    )
    .join("");
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#f4f5fb;font-family:Tahoma,Arial,sans-serif">
<div style="max-width:720px;margin:24px auto;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #e5e7f5">
<div style="background:linear-gradient(90deg,#0a0c2b,#1b1863);color:#fff;padding:20px 24px">
<div style="font-size:20px;font-weight:800">${esc(company)}</div>
<div style="font-size:13px;color:#c7d2fe">تنبيه انتهاء المستندات والإقامات والرخص</div>
</div>
<div style="padding:20px 24px">
<p style="margin:0 0 14px;color:#0d1033">هذه المستندات تنتهي قريباً أو انتهت. جدّدها ثم حدّث تاريخ الانتهاء في النظام.</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">
<thead><tr style="background:#eef0ff;color:#4338ca;text-align:right">
<th style="padding:10px">الاسم</th><th style="padding:10px">المستند</th><th style="padding:10px">تاريخ الانتهاء</th><th style="padding:10px">المدة</th><th style="padding:10px"></th>
</tr></thead><tbody>${rows}</tbody></table>
<p style="margin:18px 0 0;text-align:center"><a href="${siteUrl}/documents" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 20px;border-radius:12px;font-weight:700">فتح النظام</a></p>
</div>
<div style="padding:12px 24px;background:#fafaff;color:#94a3b8;font-size:12px">مجموعة دليفري أند مور · تصميم وتطوير محمد منصور</div>
</div></body></html>`;
  const text = items.map((i) => `${i.who} · ${i.what} · ${i.date} · ${when(i.days)}`).join("\n");
  return { subject, html, text };
}

/** Send through Resend (https://resend.com). Needs RESEND_API_KEY; ALERT_FROM is the sender address. */
export async function sendEmail(to: string[], subject: string, html: string, text: string, from?: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return { ok: false as const, error: "NO_RESEND_KEY" };
  const res = await fetch(`${process.env.RESEND_API_URL ?? "https://api.resend.com"}/emails`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: from || process.env.ALERT_FROM?.trim() || "Delivery and More Group <onboarding@resend.dev>", to, subject, html, text }),
  });
  if (!res.ok) return { ok: false as const, error: `${res.status} ${(await res.text()).slice(0, 300)}` };
  return { ok: true as const };
}

/** Collect, notify in the app, and email, for one company (`supabase` must be kept inside it). Used by the daily cron and by the "send now" button. */
export async function runAlerts(supabase: SupabaseClient, company: { id: string; name: string }, siteUrl: string, opts: { all?: boolean; onlyTo?: string[] } = {}) {
  const items = await collectAlerts(supabase, opts.all);
  const { userIds, emails } = await alertRecipients(supabase, company.id);
  const to = opts.onlyTo?.length ? opts.onlyTo : emails;
  if (items.length === 0) return { items: 0, sent: 0, to: to.length, error: null as string | null };
  if (!opts.onlyTo) {
    const notes = userIds.flatMap((u) =>
      items.slice(0, 50).map((i) => ({ user_id: u, title: `${i.what}: ${i.who}`, body: `${company.name} · ${i.date} · ${when(i.days)}`, link: i.link })),
    );
    if (notes.length) await supabase.from("notifications").insert(notes);
  }
  if (to.length === 0) return { items: items.length, sent: 0, to: 0, error: "NO_RECIPIENTS" };
  const mail = alertEmail(items, siteUrl, company.name);
  // one message per person, so addresses are not shared between recipients
  let sent = 0;
  let error: string | null = null;
  for (const addr of to.slice(0, 50)) {
    const r = await sendEmail([addr], mail.subject, mail.html, mail.text);
    if (r.ok) sent++;
    else error = r.error;
  }
  return { items: items.length, sent, to: to.length, error };
}

export function siteUrl(req?: Request) {
  const env = process.env.SITE_URL?.trim() || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  return (env || (req ? new URL(req.url).origin : "")).replace(/\/$/, "");
}
