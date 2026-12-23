import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireCap } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, accLabel, sp1, todayIso } from "@/lib/gl";
import { signedUrls } from "@/lib/storage";
import { ButtonLink, Kpi } from "@/components/ui";
import { FinanceFilters } from "@/components/FinanceFilters";
import { ExcelButton } from "@/components/ExcelButton";
import { PrintButton } from "@/components/PrintButton";
import { Avatar } from "@/components/Avatar";

export default async function StatementPage({ params, searchParams }: PageProps<"/finance/ledgers/[kind]/[id]">) {
  const ctx = await requireCap("ledger.view");
  const { kind: k, id } = await params;
  const kind = k === "party" ? "party" : "employee";
  const sp = await searchParams;
  // A person has one statement, which also lists fines, deductions and cash. The ledger-only page
  // below is for parties, and for people who may see the ledger but not the employee files.
  if (kind === "employee" && ctx.can("hr", "view")) {
    const q = new URLSearchParams({ ...(sp1(sp, "from") && { from: sp1(sp, "from") }), ...(sp1(sp, "to") && { to: sp1(sp, "to") }) }).toString();
    redirect(`/employees/${id}/statement${q ? `?${q}` : ""}`);
  }
  const { t, lang, money, date } = await getI18n();
  const supabase = await createClient();
  const from = sp1(sp, "from") || `${new Date().getFullYear()}-01-01`;
  const to = sp1(sp, "to") || todayIso();

  let title = "", sub = "", photo: string | null = null;
  if (kind === "employee") {
    const { data: e } = await supabase
      .from("employees")
      .select("full_name_ar, full_name_en, employee_no, phone, photo_path, job_type, driver_groups!employees_group_fk(name)")
      .eq("id", id)
      .maybeSingle();
    if (!e) notFound();
    title = lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar;
    sub = [e.employee_no, (e.driver_groups as unknown as { name: string } | null)?.name, e.phone].filter(Boolean).join(" · ");
    if (e.photo_path) photo = (await signedUrls(supabase, [e.photo_path])).get(e.photo_path) ?? null;
  } else {
    const { data: p } = await supabase.from("parties").select("name, name_en, phone, cr_number").eq("id", id).maybeSingle();
    if (!p) notFound();
    title = lang === "en" ? p.name_en || p.name : p.name;
    sub = [p.cr_number, p.phone].filter(Boolean).join(" · ");
  }

  const dim = kind === "employee" ? "employee_id" : "party_id";
  const [{ data: tot }, { data: lines }] = await Promise.all([
    supabase.rpc("subledger_totals", { p_kind: kind, p_company: ctx.company?.id ?? null, p_from: from, p_to: to }),
    supabase
      .from("journal_lines")
      .select("id, debit, credit, description, line_no, journal_entries!inner(id, entry_no, entry_date, description, status, source, reference), gl_accounts!inner(code, name_ar, name_en, subledger)")
      .eq(dim, id)
      .eq("gl_accounts.subledger", kind)
      .eq("journal_entries.company_id", ctx.company?.id ?? "")
      .in("journal_entries.status", ["posted", "reversed"])
      .gte("journal_entries.entry_date", from)
      .lte("journal_entries.entry_date", to)
      .limit(5000),
  ]);
  const me = ((tot ?? []) as { holder_id: string; opening: number }[]).find((r) => r.holder_id === id);
  const opening = Number(me?.opening ?? 0);
  type L = {
    id: string; debit: number; credit: number; description: string | null;
    journal_entries: { id: string; entry_no: number; entry_date: string; description: string; source: string; reference: string | null };
    gl_accounts: { code: string; name_ar: string; name_en: string | null };
  };
  const sorted = ((lines ?? []) as unknown as L[]).sort(
    (a, b) => a.journal_entries.entry_date.localeCompare(b.journal_entries.entry_date) || a.journal_entries.entry_no - b.journal_entries.entry_no,
  );
  const rows = sorted.reduce<((typeof sorted)[number] & { balance: number })[]>((acc, l) => {
    const prev = acc.length ? acc[acc.length - 1].balance : opening;
    acc.push({ ...l, balance: prev + Number(l.debit) - Number(l.credit) });
    return acc;
  }, []);
  const dr = rows.reduce((s, r) => s + Number(r.debit), 0);
  const cr = rows.reduce((s, r) => s + Number(r.credit), 0);
  const closing = opening + dr - cr;
  const side = (n: number) => (Math.abs(n) < 0.0005 ? "" : n > 0 ? t("مدين") : t("دائن"));

  return (
    <div className="mx-auto max-w-6xl">
      <div className="rise mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={title} src={photo} size={56} />
          <div>
            <div className="text-xs font-semibold text-emerald-700">{t("كشف حساب")}</div>
            <h1 className="text-[26px] font-bold leading-tight text-slate-900">{title}</h1>
            <p className="text-sm text-slate-500">{sub}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {kind === "employee" && ctx.has("voucher.issue") && <ButtonLink href={`/finance/vouchers/receipt?employee=${id}`} variant="secondary" icon="receipt">{t("سند قبض")}</ButtonLink>}
          {kind === "employee" && <ButtonLink href={`/employees/${id}`} variant="secondary" icon="employees">{t("الملف الشخصي")}</ButtonLink>}
          {kind === "party" && ctx.can("finance", "view") && <ButtonLink href={`/finance/parties/${id}`} variant="secondary" icon="party">{t("الملف")}</ButtonLink>}
          <ExcelButton
            label={t("تصدير Excel")} name={`statement-${from}-${to}`} rtl={lang === "ar"}
            head={[t("التاريخ"), t("القيد"), t("البيان"), t("الحساب"), t("مدين"), t("دائن"), t("الرصيد")]}
            rows={[
              [from, "", `${t("رصيد افتتاحي")} — ${title}`, "", null, null, opening],
              ...rows.map((r) => [r.journal_entries.entry_date, `#${r.journal_entries.entry_no}`, r.description || r.journal_entries.description, accLabel(r.gl_accounts, lang), Number(r.debit) || null, Number(r.credit) || null, Math.round(r.balance * 1000) / 1000]),
              [to, "", t("الإجمالي والرصيد النهائي"), "", Math.round(dr * 1000) / 1000, Math.round(cr * 1000) / 1000, Math.round(closing * 1000) / 1000],
            ]}
          />
          <PrintButton label={t("طباعة / PDF")} />
        </div>
      </div>
      <div className="print:hidden">
        <FinanceFilters t={t} companies={[]} company={null} mode="range" values={{ from, to }} />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="finance" icon="clock" label={t("الرصيد الافتتاحي")} value={money(opening)} />
        <Kpi module="finance" icon="up" label={t("إجمالي المدين")} value={money(dr)} />
        <Kpi module="finance" icon="dn" label={t("إجمالي الدائن")} value={money(cr)} />
        <Kpi
          module="finance"
          icon="wallet"
          label={`${t("الرصيد النهائي")} ${side(closing) ? `(${side(closing)})` : ""}`}
          value={money(Math.abs(closing))}
          negative={closing > 0 && kind === "employee"}
        />
      </div>
      <div className="card rise-2 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 text-start">{t("التاريخ")}</th>
                <th className="px-4 py-3 text-start">{t("القيد")}</th>
                <th className="px-4 py-3 text-start">{t("البيان")}</th>
                <th className="px-4 py-3 text-start">{t("الحساب")}</th>
                <th className="px-4 py-3 text-end">{t("مدين")}</th>
                <th className="px-4 py-3 text-end">{t("دائن")}</th>
                <th className="px-4 py-3 text-end">{t("الرصيد")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="bg-slate-50/60 font-semibold">
                <td className="px-4 py-2.5" colSpan={6}>{t("رصيد افتتاحي")} — {date(from)}</td>
                <td className="num px-4 py-2.5 text-end">{money(opening)}</td>
              </tr>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-indigo-50/40">
                  <td className="num whitespace-nowrap px-4 py-2.5">{r.journal_entries.entry_date}</td>
                  <td className="px-4 py-2.5">
                    <Link href={`/finance/journal/${r.journal_entries.id}`} className="num font-semibold text-brand hover:underline">#{r.journal_entries.entry_no}</Link>
                    <div className="text-[11px] text-slate-400">{t(SOURCE_LABELS[r.journal_entries.source] ?? r.journal_entries.source)}</div>
                  </td>
                  <td className="max-w-[22rem] px-4 py-2.5 text-slate-700">{r.description || r.journal_entries.description}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{r.gl_accounts.code} · {accLabel(r.gl_accounts, lang)}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-end">{Number(r.debit) ? money(r.debit) : ""}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-end">{Number(r.credit) ? money(r.credit) : ""}</td>
                  <td className="num whitespace-nowrap px-4 py-2.5 text-end font-medium">{money(r.balance)}</td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={7} className="p-8 text-center text-slate-500">{t("لا توجد حركات في هذه الفترة.")}</td></tr>
              )}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50/80 font-bold">
              <tr>
                <td className="px-4 py-3" colSpan={4}>{t("الإجمالي والرصيد النهائي")} — {date(to)}</td>
                <td className="num px-4 py-3 text-end">{money(dr)}</td>
                <td className="num px-4 py-3 text-end">{money(cr)}</td>
                <td className="num px-4 py-3 text-end">{money(closing)} {side(closing) && <span className="text-xs font-normal text-slate-500">({side(closing)})</span>}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {kind === "employee" ? t("الرصيد المدين = مبالغ على السائق أو الموظف للشركة (سلف، غرامات، عهد). الرصيد الدائن = مستحقات له.") : t("الرصيد المدين = مبالغ لنا على الجهة. الرصيد الدائن = مبالغ علينا للجهة.")}
      </p>
    </div>
  );
}
