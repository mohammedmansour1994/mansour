import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { AUDIT_ACTIONS, auditChanges, type AuditRow } from "@/lib/audit";
import { Badge } from "./ui";

/** The history of one record: who added or changed it, when, and each value before and after. */
export async function RecordHistory({ id }: { id: string }) {
  const ctx = await getCtx();
  const { t, locale } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase.rpc("finance_audit", { p_company: ctx.company?.id, p_record: id, p_limit: 50 });
  const rows = ((data ?? []) as AuditRow[])
    .map((r) => ({ ...r, list: auditChanges(r.changes, t) }))
    .filter((r) => r.action !== "UPDATE" || r.list.length);
  if (!rows.length) return null;
  return (
    <details className="card mb-6 mt-6 p-5 print:hidden">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">{t("سجل التعديلات")} ({rows.length})</summary>
      <ul className="mt-4 divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2 text-slate-500">
              <Badge tone={AUDIT_ACTIONS[r.action]?.tone}>{t(AUDIT_ACTIONS[r.action]?.label ?? r.action)}</Badge>
              <b className="text-slate-800">{r.user_name ?? "—"}</b>
              <span>{new Date(r.at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuwait" })}</span>
            </div>
            <AuditList list={r.list} changed={t("تغيّر")} />
          </li>
        ))}
      </ul>
    </details>
  );
}

export function AuditList({ list, changed }: { list: ReturnType<typeof auditChanges>; changed: string }) {
  if (!list.length) return null;
  return (
    <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
      {list.map((c, i) => (
        <li key={i}>
          {c.field}: {c.to === undefined ? changed : <><s className="text-slate-500"><bdi>{c.from}</bdi></s> <span aria-hidden>←</span> <b className="text-slate-800"><bdi>{c.to}</bdi></b></>}
        </li>
      ))}
    </ul>
  );
}
