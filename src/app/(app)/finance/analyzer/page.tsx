import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, TYPE_LABELS, accLabel, loadGl, monthBounds, sp1, todayIso, topGroup, type AccType } from "@/lib/gl";
import { Icon } from "@/components/Icon";
import { FxHead } from "@/components/fx/Fx";
import { Analyzer, type AnLine } from "@/components/fx/Analyzer";

const PAGE = 1000, MAX = 20000;
type Raw = {
  account_id: string; debit: number; credit: number; description: string | null;
  employees: { full_name_ar: string; full_name_en: string | null } | null; parties: { name: string; name_en: string | null } | null; cost_centers: { code: string; name_ar: string; name_en: string | null } | null;
  journal_entries: { id: string; entry_no: number; entry_date: string; description: string; source: string; company_id: string };
};

/** Free analysis of the posted lines: choose what goes in the rows and the columns, and open any figure. */
export default async function AnalyzerPage({ searchParams }: PageProps<"/finance/analyzer">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, date } = await getI18n();
  const valid = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "");
  const from = valid(sp1(sp, "from")) || `${monthBounds().year}-01-01`, to = valid(sp1(sp, "to")) || todayIso();
  const group = sp1(sp, "co") === "all" && ctx.allCompanies.length > 1;
  const supabase = await createClient(group ? { allCompanies: true } : {});
  const gl = await loadGl(supabase);
  const raw: Raw[] = [];
  let more = true;
  for (let at = 0; more && at < MAX; at += PAGE) {
    let q = supabase.from("journal_lines")
      .select("account_id, debit, credit, description, employees(full_name_ar, full_name_en), parties(name, name_en), cost_centers(code, name_ar, name_en), journal_entries!inner(id, entry_no, entry_date, description, source, status, company_id)")
      .in("journal_entries.status", ["posted", "reversed"]).gte("journal_entries.entry_date", from).lte("journal_entries.entry_date", to);
    if (!group) q = q.eq("journal_entries.company_id", ctx.company!.id);
    const { data, error } = await q.order("id").range(at, at + PAGE - 1);
    if (error) throw new Error(error.message);
    raw.push(...((data ?? []) as unknown as Raw[]));
    more = (data ?? []).length === PAGE;
  }
  const none = t("بدون"), nm = (a: string, b: string | null) => (lang === "en" ? b || a : a);
  const co = new Map(ctx.allCompanies.map((c) => [c.id, nm(c.name, c.name_en)]));
  const lines: AnLine[] = raw.map((l) => {
    const e = l.journal_entries, a = gl.byId.get(l.account_id), g = a && topGroup(gl, a);
    return {
      type: a ? t(TYPE_LABELS[a.type as AccType]) : none, group: g ? `${g.code} ${accLabel(g, lang)}` : none, account: a ? `${a.code} ${accLabel(a, lang)}` : none,
      month: e.entry_date.slice(0, 7), source: t(SOURCE_LABELS[e.source] ?? e.source), party: l.parties ? nm(l.parties.name, l.parties.name_en) : none,
      person: l.employees ? nm(l.employees.full_name_ar, l.employees.full_name_en) : none, center: l.cost_centers ? `${l.cost_centers.code} ${nm(l.cost_centers.name_ar, l.cost_centers.name_en)}` : none,
      company: co.get(e.company_id) ?? "—", entry: `#${e.entry_no} ${e.description}`, id: e.id, no: e.entry_no, date: e.entry_date, text: l.description || e.description, d: Math.round(Number(l.debit) * 1000), c: Math.round(Number(l.credit) * 1000),
    };
  });
  const dims = [["type", t("نوع الحساب")], ["group", t("المجموعة")], ["account", t("الحساب")], ["month", t("الشهر")], ["source", t("المصدر")], ["party", t("العميل / المورد")], ["person", t("الموظف")], ["center", t("مركز التكلفة")], ...(group ? [["company", t("الشركة")]] : []), ["entry", t("القيد")]] as [string, string][];

  return (
    <div className="fx">
      <FxHead title={t("محلل القيود")} sub={`${date(from)} – ${date(to)} · ${lines.length.toLocaleString("en-US")} ${t("سطر")}`} actions={<><Link href="/finance/journal?e=first"><Icon name="journal" /> {t("إدارة القيود")}</Link><Link href="/finance"><Icon name="apps" /> {t("كل شاشات المالية")}</Link></>}>
        <form className="fx-flt">
          {ctx.allCompanies.length > 1 && <label>{t("الشركة")}<select name="co" defaultValue={group ? "all" : ""}><option value="">{nm(ctx.company!.name, ctx.company!.name_en)}</option><option value="all">{t("كل الشركات مجمّعة")}</option></select></label>}
          <label>{t("من")}<input type="date" name="from" defaultValue={from} /></label>
          <label>{t("إلى")}<input type="date" name="to" defaultValue={to} /></label>
          <button className="fx-go">{t("عرض")}</button>
        </form>
      </FxHead>
      {more && <p role="status" className="mb-3 text-sm wrn">{t("الفترة فيها أكتر من 20 ألف سطر، والمعروض أول 20 ألف بس. اختار فترة أقصر.")}</p>}
      <Analyzer
        lines={lines} dims={dims} rtl={lang === "ar"} group={group} name={`${t("محلل القيود")} ${from} ${to}`}
        L={{ dims: t("الأبعاد"), rows: t("في الصفوف"), cols: t("في الأعمدة"), avail: t("متاح للإضافة"), noCol: t("بدون أعمدة"), measures: t("المقاييس"), debit: t("مدين"), credit: t("دائن"), net: t("الصافي"), count: t("عدد القيود"), total: t("الإجمالي"), add: t("إضافة"), remove: t("إزالة"), up: t("لأعلى"), down: t("لأسفل"), data: t("البيانات"), chart: t("الرسم"), excel: t("تنزيل Excel"), none: t("لا توجد قيود مُرحَّلة في هذه الفترة."), entries: t("القيود"), close: t("إغلاق"), other: t("أخرى"), pick: t("اضغط على أي رقم يفتح القيود اللي تحته."), chartFor: t("الرسم حسب"), debitCredit: t("مدين ودائن"), date: t("التاريخ"), text: t("البيان"), more: t("المعروض أول 200 سطر."), search: t("بحث"), expand: t("فتح كل البنود"), fold: t("طي البنود") }}
      />
    </div>
  );
}
