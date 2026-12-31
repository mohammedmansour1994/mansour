import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { peopleNames } from "@/lib/people";
import { monthBounds, sp1 } from "@/lib/gl";
import { FS_COLS, FS_TABS, loadStatement, type FsCol, type FsTab } from "@/lib/fx";
import { Icon } from "@/components/Icon";
import { FxHead } from "@/components/fx/Fx";
import { StatementBoard, type Note } from "@/components/fx/StatementBoard";

/** The financial statements on one screen: compare, open any line, see the waterfall, and comment on a figure. */
export default async function Statements({ searchParams }: PageProps<"/finance/statements">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const tab: FsTab = sp1(sp, "tab") in FS_TABS ? (sp1(sp, "tab") as FsTab) : "nature";
  const col: FsCol = sp1(sp, "col") in FS_COLS ? (sp1(sp, "col") as FsCol) : "m-prev";
  const mb = monthBounds(sp1(sp, "month")), group = sp1(sp, "co") === "all" && ctx.allCompanies.length > 1, flow = sp1(sp, "view") === "flow";
  const supabase = await createClient(group ? { allCompanies: true } : {});
  const period = `${mb.ym}:${col}`;
  const [st, saved] = await Promise.all([
    loadStatement(supabase, group ? null : ctx.company!.id, mb.ym, tab, col, lang, t),
    group ? Promise.resolve({ data: [] }) : supabase.from("statement_comments").select("id, row_key, body, critical, created_by, created_at").eq("company_id", ctx.company!.id).eq("statement", tab).eq("period", period).order("created_at", { ascending: false }).limit(200),
  ]);
  const names = await peopleNames(supabase, (saved.data ?? []).map((c) => c.created_by));
  const notes: Note[] = (saved.data ?? []).map((c) => ({ id: c.id, row: c.row_key, body: c.body, critical: c.critical, by: names.get(c.created_by) ?? "—", at: new Date(c.created_at).toLocaleString(locale, { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kuwait" }), own: c.created_by === ctx.profile.id }));

  const mn = (iso: string, long = true) => new Date(`${iso}T00:00:00`).toLocaleDateString(locale, { month: long ? "long" : "short", year: "numeric" });
  const asOf = tab === "bs", ytd = col.startsWith("y");
  const cur = asOf ? `${t("في")} ${date(st.to)}` : ytd ? `${t("من أول السنة حتى")} ${mn(st.to)}` : mn(st.to);
  const was = st.budget ? t("الموازنة") : asOf ? `${t("في")} ${date(st.cmp!.to)}` : ytd ? `${t("نفس الفترة من")} ${st.cmp!.from.slice(0, 4)}` : mn(st.cmp!.to);
  const url = (o: Record<string, string>) => { const q = new URLSearchParams({ tab, col, month: mb.ym, ...(group ? { co: "all" } : {}), ...(flow ? { view: "flow" } : {}), ...o }); return `/finance/statements?${q}`; };

  // short findings, worked out from the figures on the page
  const row = (k: string) => st.rows.find((r) => r.k === k), pct = (a: number, b: number) => (Math.abs(b) < 0.0005 ? null : Math.round(((a - b) / Math.abs(b)) * 1000) / 10);
  const versus = (a: number, b: number) => { const p = pct(a, b); return p === null ? t("ولا يوجد رقم سابق للمقارنة.") : `${p >= 0 ? t("بزيادة") : t("بانخفاض")} ${Math.abs(p)}% ${t("عن")} ${was} (${money(b)}).`; };
  const comma = lang === "ar" ? "، " : ", ";
  const ins: { title: string; text: string }[] = [];
  const say = (title: string, k: string) => { const r = row(k); if (r) ins.push({ title, text: `${r.label}: ${money(r.a)}${comma}${versus(r.a, r.b)}` }); };
  if (tab === "nature" || tab === "fn") {
    say(t("الإيرادات"), "rev"); if (tab === "fn") say(t("مجمل الربح"), "gross"); say(t("الربح قبل الإهلاك ورسوم البنوك"), "ebitda"); say(t("النتيجة النهائية"), "net");
    const r = row("rev"), n = row("net");
    if (r && n && r.a > 0) ins.push({ title: t("هامش الربح"), text: `${t("من كل 100 دينار إيراد بيفضل")} ${Math.round((n.a / r.a) * 1000) / 10} ${t("دينار ربح.")}${r.b > 0 ? ` ${t("في فترة المقارنة كان")} ${Math.round((n.b / r.b) * 1000) / 10}.` : ""}` });
  }
  if (tab === "bs") { say(t("الأصول"), "ta"); say(t("الخصوم"), "tl"); say(t("حقوق الملكية"), "te"); const l = row("tl"), e = row("te"); if (l && e && e.a > 0) ins.push({ title: t("المديونية"), text: `${t("الخصوم تساوي")} ${Math.round((l.a / e.a) * 100)}% ${t("من حقوق الملكية.")}` }); }
  if (tab === "cf") { say(t("النقد من التشغيل"), "operating"); say(t("رصيد آخر الفترة"), "close"); }
  if (tab === "eq") { say(t("ربح الفترة"), "profit"); say(t("رصيد آخر الفترة"), "close"); }
  const big = st.rows.filter((r) => r.kind === "line" && r.acc && !st.rows.some((x) => x.p === r.k)).sort((a, b) => Math.abs(b.a - b.b) - Math.abs(a.a - a.b)).slice(0, 3).filter((r) => Math.abs(r.a - r.b) > 0.0005);
  if (big.length) ins.push({ title: t("أكبر التغيرات"), text: big.map((r) => `${r.label}: ${r.a - r.b > 0 ? "+" : "−"}${money(Math.abs(r.a - r.b))}`).join(comma) });
  if (notes.length) ins.unshift({ title: t("ملخص التعليقات"), text: `${notes.length} ${t("تعليق")}${comma}${t("منها")} ${notes.filter((n) => n.critical).length} ${t("مهم")}. ${notes.slice(0, 3).map((n) => `${st.rows.find((r) => r.k === n.row)?.label ?? ""}: ${n.body}`).join(" · ")}` });

  const a = row("ta"), z = row("tle"), off = a && z ? Math.round((a.a - z.a) * 1000) / 1000 : 0;
  return (
    <div className="fx">
      <FxHead title={t("القوائم المالية")} sub={`${group ? t("كل الشركات مجمّعة") : lang === "en" ? ctx.company!.name_en || ctx.company!.name : ctx.company!.name} · ${cur}`} actions={<><Link href={url({ view: flow ? "table" : "flow" })}><Icon name={flow ? "sheet" : "perf"} /> {flow ? t("الجدول فقط") : t("عرض الشلال")}</Link><Link href="/finance"><Icon name="apps" /> {t("كل شاشات المالية")}</Link></>}>
        <form className="fx-flt">
          <input type="hidden" name="tab" value={tab} />{flow && <input type="hidden" name="view" value="flow" />}
          {ctx.allCompanies.length > 1 && <label>{t("الشركة")}<select name="co" defaultValue={group ? "all" : ""}><option value="">{lang === "en" ? ctx.company!.name_en || ctx.company!.name : ctx.company!.name}</option><option value="all">{t("كل الشركات مجمّعة")}</option></select></label>}
          <label>{t("الشهر")}<input type="month" name="month" defaultValue={mb.ym} /></label>
          <label>{t("المقارنة")}<select name="col" defaultValue={col}>{Object.entries(FS_COLS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</select></label>
          <button className="fx-go">{t("عرض")}</button>
        </form>
        <nav className="fx-tabs mt-2">{Object.entries(FS_TABS).map(([k, l]) => <Link key={k} href={url({ tab: k })} aria-current={k === tab ? "page" : undefined}>{t(l)}</Link>)}</nav>
      </FxHead>
      {st.budget && !st.hasBudget && <p className="mb-3 text-sm wrn">{t("لم تُحدَّد موازنة لهذه الفترة بعد.")} <Link href="/finance/budget">{t("تحديد الموازنة")}</Link></p>}
      {col.endsWith("bud") && !st.budget && <p className="mb-3 text-sm mut">{t("الموازنة موجودة للإيرادات والمصروفات فقط، فالمقارنة هنا بالفترة السابقة.")}</p>}
      {Math.abs(off) >= 0.01 && <p className="mb-3 text-sm neg">{t("الميزانية غير متوازنة، الفرق")} {money(off)}</p>}
      <StatementBoard
        key={`${tab}-${period}-${group}`}
        rows={st.rows} notes={notes} insights={ins} flow={flow} budget={st.budget} rtl={lang === "ar"}
        name={`${t(FS_TABS[tab])} ${mb.ym}`} context={group ? null : { statement: tab, period }}
        range={{ from: asOf ? `${mb.year}-01-01` : st.from, to: st.to }}
        colour={tab !== "bs"} chart={tab === "nature" || tab === "fn" || tab === "cf"}
        head={[t("البند"), cur, was, t("الفرق"), "%"]}
        L={{ comments: t("التعليقات"), insights: t("قراءة سريعة"), info: t("شرح الشاشة"), excel: t("تنزيل Excel"), full: t("ملء الشاشة"), print: t("طباعة"), all: t("كل التعليقات"), add: t("إضافة تعليق"), save: t("حفظ التعليق"), critical: t("مهم"), del: t("حذف"), pick: t("اضغط على أي رقم في الجدول عشان تكتب تعليق عليه."), none: t("لا توجد تعليقات بعد."), group: t("التعليقات بتتكتب على كل شركة لوحدها."), close: t("إغلاق"), ledger: t("كشف حركة الحساب"), up: t("إيراد أو زيادة"), down: t("مصروف أو نقص"), sum: t("إجمالي"), expand: t("فتح كل البنود"), fold: t("طي البنود"), empty: t("لا توجد قيود مُرحَّلة في هذه الفترة."), write: t("اكتب تعليقك"), help: t("الأخضر تغيّر في صالح الشركة والأحمر العكس. اضغط على اسم البند يفتح تفاصيله، وعلى أي رقم عشان تعلّق عليه. المصروفات مكتوبة بالسالب. المثلث في ركن الرقم معناه إن عليه تعليق.") }}
      />
    </div>
  );
}
