import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { sp1 } from "@/lib/gl";
import { AUDIT_ACTIONS, AUDIT_TABLES, auditChanges, type AuditRow } from "@/lib/audit";
import { Badge, Flash, PageHeader } from "@/components/ui";
import { AuditList } from "@/components/RecordHistory";
import { FinanceFilters } from "@/components/FinanceFilters";

const PAGE = 100;

/** Audit trail of finance: who added, changed or deleted what, and when. Nobody can edit it. */
export default async function AuditPage({ searchParams }: PageProps<"/finance/audit">) {
  const ctx = await getCtx();
  if (!ctx.can("finance", "edit") && !ctx.has("users.manage")) redirect("/?denied=1");
  const sp = await searchParams;
  const { t, locale } = await getI18n();
  const supabase = await createClient();
  const table = AUDIT_TABLES[sp1(sp, "table")] ? sp1(sp, "table") : "";
  const from = sp1(sp, "from"), to = sp1(sp, "to");
  const page = Math.max(0, Math.floor(Number(sp1(sp, "page"))) || 0);
  const { data, error } = await supabase.rpc("finance_audit", {
    p_company: ctx.company?.id, p_from: from || null, p_to: to || null, p_table: table || null, p_limit: PAGE + 1, p_offset: page * PAGE,
  });
  const rows = (data ?? []) as AuditRow[];
  const link = (p: number) => `/finance/audit?table=${table}&from=${from}&to=${to}&page=${p}`;
  const pager = "rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50";

  return (
    <div>
      <PageHeader module="finance" icon="permissions" title={t("سجل العمليات المالية")} subtitle={t("مين عمل إيه وإمتى، والقيمة قبل وبعد. السجل لا يمكن تعديله")} />
      <Flash error={error?.message} />
      <FinanceFilters
        t={t} companies={[]} company={null} mode="range" values={{ from, to }}
        extra={
          <select name="table" defaultValue={table} aria-label={t("النوع")} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand">
            <option value="">{t("كل العمليات")}</option>
            {Object.entries(AUDIT_TABLES).map(([k, v]) => <option key={k} value={k}>{t(v.label)}</option>)}
          </select>
        }
      />
      <ul className="card mb-4 divide-y divide-slate-100">
        {rows.slice(0, PAGE).map((r) => {
          const x = AUDIT_TABLES[r.table_name];
          const name = <>{t(x?.label ?? r.table_name)} <bdi>{r.label}</bdi></>;
          return (
            <li key={r.id} className="px-5 py-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2">
                  <Badge tone={AUDIT_ACTIONS[r.action]?.tone}>{t(AUDIT_ACTIONS[r.action]?.label ?? r.action)}</Badge>
                  {x?.href && r.record_id && r.action !== "DELETE" ? <Link href={x.href + r.record_id} className="font-semibold text-brand hover:underline">{name}</Link> : <b className="text-slate-800">{name}</b>}
                </span>
                <span className="text-xs text-slate-500">{r.user_name ?? t("النظام")} · {new Date(r.at).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuwait" })}</span>
              </div>
              <AuditList list={auditChanges(r.changes, t)} changed={t("تغيّر")} />
            </li>
          );
        })}
        {!rows.length && <li className="p-8 text-center text-sm text-slate-500">{t("لا توجد بيانات بعد.")}</li>}
      </ul>
      <div className="flex justify-between">
        {page > 0 ? <Link href={link(page - 1)} className={pager}>{t("الأحدث")}</Link> : <span />}
        {rows.length > PAGE && <Link href={link(page + 1)} className={pager}>{t("الأقدم")}</Link>}
      </div>
    </div>
  );
}
