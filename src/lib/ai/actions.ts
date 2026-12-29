import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/server";
import { companyPeople, sendEmail } from "@/lib/alerts";

export type Co = { id: string; name: string };
import type { AgentId } from "./agents";
import { agentById } from "./agents";

/** Roles that read each AI employee's daily report. */
export const AGENT_AUDIENCE: Record<AgentId, string[]> = {
  hr: ["gm", "hr"],
  it: ["gm", "sys_admin"],
  accounts: ["gm", "finance"],
  finance: ["gm", "finance"],
  operations: ["gm", "ops_manager"],
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const validEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

/** Keep a record of what the AI employees did. Silently skipped if the log table is not there yet. */
export async function logActivity(row: { agent: AgentId; kind: string; summary: string; details?: Record<string, unknown>; company: Co | null; actor?: string | null }) {
  if (!hasAdminKey()) return;
  try {
    await createAdminClient().from("ai_activity").insert({ agent: row.agent, kind: row.kind, summary: row.summary.slice(0, 2000), details: { ...row.details, company_id: row.company?.id ?? null }, actor: row.actor ?? null });
  } catch {
    /* table missing: the log is optional */
  }
}

/** In-app notification to every active user of the company with one of `roles` (and/or to given user ids). */
export async function notifyRoles(company: Co | null, agent: AgentId, roles: string[], userIds: string[], title: string, body: string, link?: string | null) {
  if (!hasAdminKey()) return { ok: false, error: "NO_SERVICE_ROLE_KEY", sent: 0 };
  const admin = createAdminClient();
  const ids = new Set(userIds);
  if (roles.length && company) {
    for (const p of await companyPeople(admin, roles, company.id)) ids.add(p.id);
  }
  if (!ids.size) return { ok: false, error: "NO_RECIPIENTS", sent: 0 };
  const a = agentById(agent)!;
  const rows = [...ids].map((u) => ({ user_id: u, title: `🤖 ${a.name}: ${title}`.slice(0, 300), body: `${company ? `${company.name}\n` : ""}${body}`.slice(0, 2000), link: link && link.startsWith("/") ? link : "/ai" }));
  const { error } = await admin.from("notifications").insert(rows);
  if (error) return { ok: false, error: error.message, sent: 0 };
  return { ok: true, sent: rows.length };
}

export function agentEmailHtml(agent: AgentId, subject: string, body: string, siteUrl: string, company: string) {
  const a = agentById(agent)!;
  const paras = esc(body)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px;line-height:1.8">${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
  return `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;background:#f4f5fb;font-family:Tahoma,Arial,sans-serif">
<div style="max-width:680px;margin:24px auto;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #e5e7f5">
<div style="background:linear-gradient(90deg,#0a0c2b,${a.c2});color:#fff;padding:20px 24px">
<div style="font-size:20px;font-weight:800">${esc(company)}</div>
<div style="font-size:13px;color:#e0e7ff">${esc(a.name)} · ${esc(a.title)} (مساعد ذكي)</div>
</div>
<div style="padding:22px 24px;color:#0d1033;font-size:15px">
<div style="font-size:17px;font-weight:800;margin-bottom:12px">${esc(subject)}</div>
${paras}
${siteUrl ? `<p style="margin:18px 0 0;text-align:center"><a href="${siteUrl}/ai" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 20px;border-radius:12px;font-weight:700">فتح النظام</a></p>` : ""}
</div>
<div style="padding:12px 24px;background:#fafaff;color:#94a3b8;font-size:12px">رسالة من الموظف الذكي في نظام مجموعة دليفري أند مور. للاستفسار تواصل مع إدارتك.</div>
</div></body></html>`;
}

/** Email addresses of the given employees / users that the caller's client is allowed to see. */
export async function resolveEmails(sb: SupabaseClient, a: { employee_ids?: string[]; roles?: string[]; emails?: string[] }) {
  const out = new Set<string>();
  const unknown: string[] = [];
  if (a.employee_ids?.length) {
    const { data } = await sb.from("employees").select("id, email, full_name_ar").in("id", a.employee_ids.slice(0, 200));
    for (const e of data ?? []) if (e.email && validEmail(e.email)) out.add(e.email.toLowerCase());
      else unknown.push(e.full_name_ar);
  }
  if (a.roles?.length) {
    const { data } = await sb.from("profiles").select("email").in("role", a.roles).eq("is_active", true);
    for (const p of data ?? []) if (p.email && validEmail(p.email)) out.add(p.email.toLowerCase());
  }
  if (a.emails?.length) {
    // only addresses already in the system: users, employees or the alert list
    const list = a.emails.map((e) => e.trim().toLowerCase()).filter(validEmail);
    if (list.length) {
      const [{ data: p }, { data: e }, { data: x }] = await Promise.all([
        sb.from("profiles").select("email").in("email", list),
        sb.from("employees").select("email").in("email", list),
        sb.from("alert_emails").select("email").in("email", list),
      ]);
      const known = new Set([...(p ?? []), ...(e ?? []), ...(x ?? [])].map((r) => String(r.email).toLowerCase()));
      for (const l of list) if (known.has(l)) out.add(l);
        else unknown.push(l);
    }
  }
  return { emails: [...out], without_email_or_unknown: unknown };
}

/**
 * Each AI employee's own address, e.g. reem@mansour.com, when AI_EMAIL_DOMAIN is set
 * (the domain must be verified in Resend). Replies go to the same address.
 */
export function agentAddress(agent: AgentId) {
  const domain = process.env.AI_EMAIL_DOMAIN?.trim().replace(/^@/, "");
  if (!domain) return null;
  const a = agentById(agent)!;
  return `${a.nameEn.toLowerCase()}@${domain}`;
}

export async function sendAgentEmail(agent: AgentId, to: string[], subject: string, body: string, siteUrl: string, company: string) {
  const html = agentEmailHtml(agent, subject, body, siteUrl, company);
  const addr = agentAddress(agent);
  const a = agentById(agent)!;
  const from = addr ? `${a.nameEn} · Delivery and More Group <${addr}>` : undefined;
  let sent = 0;
  let error: string | null = null;
  for (const rcpt of to.slice(0, 100)) {
    const r = await sendEmail([rcpt], `${company} · ${subject}`, html, body, from);
    if (r.ok) sent++;
    else error = r.error;
  }
  return { sent, of: to.length, error };
}
