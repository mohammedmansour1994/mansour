import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { TYPE_LABELS, accLabel, loadGl, sp1, todayIso, type AccType, type GlAccount } from "@/lib/gl";
import { accountLines } from "@/lib/account-lines";
import { PageHeader } from "@/components/ui";
import { AccountMovement } from "@/components/AccountMovement";
import { FinanceFilters } from "@/components/FinanceFilters";

/** General ledger: every movement of one account, or of a whole group, with a running balance. */
export default async function LedgerReport({ searchParams }: PageProps<"/finance/reports/ledger">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, date } = await getI18n();
  const supabase = await createClient();
  const from = sp1(sp, "from") || `${new Date().getFullYear()}-01-01`;
  const to = sp1(sp, "to") || todayIso();
  const gl = await loadGl(supabase);
  const account = gl.byId.get(sp1(sp, "account")) ?? gl.byCode.get("1120") ?? gl.postable[0];
  const under = (a: GlAccount): GlAccount[] => [a, ...(gl.children.get(a.id) ?? []).flatMap(under)];
  const accs = account ? under(account) : [];
  const { opening, lines, cut } = await accountLines(supabase, ctx.company?.id, accs.map((a) => a.id), from, to);

  return (
    <div>
      <PageHeader module="finance" icon="ledger" title={t("الأستاذ العام")} subtitle={account ? `${account.code} · ${accLabel(account, lang)} · ${date(from)} — ${date(to)}` : undefined} />
      <div className="print:hidden">
        <FinanceFilters
          t={t} companies={[]} company={null} mode="range" values={{ from, to }}
          extra={
            <select name="account" defaultValue={account?.id} aria-label={t("الحساب")} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand sm:w-auto sm:max-w-sm">
              {(Object.keys(TYPE_LABELS) as AccType[]).map((k) => (
                <optgroup key={k} label={t(TYPE_LABELS[k])}>
                  {gl.all.filter((a) => a.type === k).map((a) => <option key={a.id} value={a.id}>{a.code} · {accLabel(a, lang)}</option>)}
                </optgroup>
              ))}
            </select>
          }
        />
      </div>
      {cut && <p className="mb-3 text-sm text-amber-800">{t("الحركات كثيرة، والظاهر جزء منها فقط. اختر فترة أقصر.")}</p>}
      {account && (
        <AccountMovement
          name={`ledger-${account.code}`} type={account.type} opening={opening} lines={lines} from={from}
          accounts={accs.length > 1 ? new Map(accs.map((a) => [a.id, accLabel(a, lang)])) : undefined}
        />
      )}
    </div>
  );
}
