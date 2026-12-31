import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { monthBounds, sp1 } from "@/lib/gl";
import { closeStatus, monthsBack, type CloseTask } from "@/lib/fx";
import { Icon } from "@/components/Icon";
import { Donut, FxCard, FxHead } from "@/components/fx/Fx";

const COLOR = { done: "#19a979", diff: "#e8743b", todo: "#5899da" };

/** Month close: every step is checked against the books, so nobody has to tick a list. */
export default async function CloseOverview({ searchParams }: PageProps<"/finance/close">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const now = monthBounds(), asked = sp1(sp, "month"), end = asked && asked > now.ym ? asked : now.ym;
  const wanted = monthBounds(asked || monthsBack(now.ym, 2)[0].ym);
  const months = monthsBack(wanted.ym < monthsBack(end, 4)[0].ym ? wanted.ym : end, 4);
  const all = await closeStatus(supabase, ctx.company!.id, months, t, money, lang);
  const c = all.find((x) => x.ym === wanted.ym) ?? all[all.length - 1];
  const nm = (ym: string) => { const b = monthBounds(ym); return new Date(b.year, b.month - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" }); };
  const pct = (x: { done: number; tasks: CloseTask[] }) => Math.round((x.done / x.tasks.length) * 100), p = pct(c);
  const col = (n: number) => (n === 100 ? "#30914c" : n < 50 ? "#cc1919" : "#e78c07"), tone = p === 100 ? "pos" : p < 50 ? "neg" : "wrn";
  const by = (s: CloseTask["state"]) => c.tasks.filter((x) => x.state === s);
  const late = c.tasks.filter((x) => x.late > 0).sort((a, b) => b.late - a.late), left = c.tasks.filter((x) => x.state !== "done");
  const row = (x: CloseTask) => <tr key={x.key}><td><Link href={x.href}>{x.name}</Link><br /><span className="mut">{x.note}</span></td><td className="e">{x.late ? <b className="neg">{x.late}</b> : <bdi>{date(x.due)}</bdi>}</td></tr>;

  return (
    <div className="fx">
      <FxHead title={t("نظرة عامة على إقفال الشهر")} sub={`${nm(c.ym)} · ${c.closed ? t("مقفول") : t("مفتوح للتسجيل")}`} actions={<><Link href="/finance/periods"><Icon name="periods" /> {t("قفل وفتح الشهور")}</Link><Link href="/finance"><Icon name="apps" /> {t("كل شاشات المالية")}</Link></>}>
        <form className="fx-flt"><label>{t("الشهر")}<input type="month" name="month" defaultValue={c.ym} /></label><button className="fx-go">{t("عرض")}</button></form>
      </FxHead>
      <div className="fx-cards">
        <FxCard title={t("تقدم الإقفال")} kpi={<><b className={tone}>{p}%</b><span>{c.done}/{c.tasks.length} {t("خطوة")}</span></>}>
          <div className="fx-bd"><h3>{t("الخطوات حسب الحالة")}</h3><Donut fmt={String} center={String(c.tasks.length)} data={[{ name: t("مكتملة"), value: c.done, color: COLOR.done }, { name: t("فيها فروق"), value: by("diff").length, color: COLOR.diff }, { name: t("لم تتم بعد"), value: by("todo").length, color: COLOR.todo }]} /></div>
        </FxCard>
        <FxCard title={t("نسبة الإنجاز")} sub={t("حسب الشهر")}>
          <div className="fx-li">{[...all].reverse().map((x) => <Link key={x.ym} href={`/finance/close?month=${x.ym}`} aria-current={x.ym === c.ym}><span>{nm(x.ym)}<u className="fx-bul" style={{ display: "block", height: 9, marginTop: 7 }}><i style={{ width: `${pct(x)}%`, background: col(pct(x)) }} /></u></span><b className="n">{pct(x)}%</b></Link>)}</div>
        </FxCard>
        <FxCard title={t("خطوات متأخرة")} sub={t("عدّى موعدها")} count={late.length}>
          {late.length ? <table className="fx-t"><thead><tr><th>{t("الخطوة")}</th><th className="e">{t("أيام التأخير")}</th></tr></thead><tbody>{late.map(row)}</tbody></table> : <p className="fx-none">{t("لا توجد خطوات متأخرة.")}</p>}
        </FxCard>
        <FxCard title={t("فروق تحتاج مراجعة")} count={by("diff").length}>
          {by("diff").length ? <div className="fx-li">{by("diff").map((x) => <Link key={x.key} href={x.href}><Icon name="bad" /><span>{x.name}<small>{x.note}</small></span></Link>)}</div> : <p className="fx-none">{t("لا توجد فروق.")}</p>}
        </FxCard>
        <FxCard title={t("المتبقي للإقفال")} sub={t("كل خطوة بتتعلم لوحدها لما الشغل يتسجل")} count={left.length}>
          {left.length ? <table className="fx-t"><thead><tr><th>{t("الخطوة")}</th><th className="e">{t("الموعد")}</th></tr></thead><tbody>{left.filter((x) => !x.late).map(row)}{late.map((x) => row({ ...x, late: 0 }))}</tbody></table> : <p className="fx-none">{t("الشهر جاهز ومقفول.")}</p>}
        </FxCard>
        <FxCard title={t("مكتملة")} count={c.done}><div className="fx-li">{by("done").map((x) => <Link key={x.key} href={x.href}><Icon name="ok" /><span>{x.name}<small>{x.note}</small></span></Link>)}</div></FxCard>
      </div>
    </div>
  );
}
