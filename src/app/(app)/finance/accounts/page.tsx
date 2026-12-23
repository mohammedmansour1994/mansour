import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { SYSTEM_ACCOUNTS, TYPE_LABELS, accLabel, accountTotals, loadGl, rolledBalance, sp1, todayIso, type GlAccount } from "@/lib/gl";
import { Badge, Card, Field, Flash, PageHeader, btnCls, btnDangerCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { getCards } from "@/lib/cards";
import { addAccount, addCard, addSimpleAccount, deleteAccount, renameAccount, toggleAccount, toggleCard } from "../actions";

export default async function AccountsPage({ searchParams }: PageProps<"/finance/accounts">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const [gl, totals, cards] = await Promise.all([loadGl(supabase), accountTotals(supabase, null, null, todayIso()), getCards()]);
  const roots = gl.all.filter((a) => !a.parent_id).sort((a, b) => a.sort - b.sort);
  const canEdit = ctx.can("finance", "edit");
  // a card can be held by an employee of any company
  const { data: people } = canEdit
    ? await (await createClient({ allCompanies: true })).from("employees").select("id, full_name_ar, full_name_en").neq("status", "terminated").order("full_name_ar").limit(5000)
    : { data: null };
  const banks = gl.all.filter((a) => a.is_cash);
  const groups = gl.all.filter((a) => !a.is_postable && a.code.length === 4 && a.type === "expense");

  const editor = (a: GlAccount) => (
    <details className="group/edit">
      <summary className="inline-flex cursor-pointer list-none rounded-lg px-3 py-2 text-xs font-bold text-brand hover:bg-brand-50 [&::-webkit-details-marker]:hidden">{t("تعديل")}</summary>
      <div className="mt-2 min-w-56 rounded-xl border border-slate-200 bg-white p-3 text-start font-normal">
        <form action={renameAccount} className="space-y-2">
          <input type="hidden" name="id" value={a.id} />
          <input name="name_ar" required defaultValue={a.name_ar} aria-label={t("الاسم بالعربية")} className={inputCls} />
          <input name="name_en" dir="ltr" defaultValue={a.name_en ?? ""} aria-label={t("الاسم بالإنجليزية")} placeholder="English" className={inputCls} />
          {a.type === "asset" && a.is_postable && !a.subledger && !SYSTEM_ACCOUNTS.has(a.code) && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="hidden" name="cash_shown" value="1" />
              <input type="checkbox" name="is_cash" value="1" defaultChecked={a.is_cash} className="h-4 w-4" /> {t("بنك أو صندوق (أدفع منه وأقبض فيه)")}
            </label>
          )}
          <SubmitButton className={btnCls}>{t("حفظ")}</SubmitButton>
        </form>
        {!SYSTEM_ACCOUNTS.has(a.code) && (
          <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
            {a.is_postable && (
              <form action={toggleAccount}>
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="active" value={a.is_active ? "0" : "1"} />
                <button className={btnSecondaryCls}>{a.is_active ? t("إيقاف") : t("تفعيل")}</button>
              </form>
            )}
            {!gl.children.get(a.id)?.length && a.parent_id && (
              <form action={deleteAccount}>
                <input type="hidden" name="id" value={a.id} />
                <button className={btnDangerCls}>{t("حذف")}</button>
              </form>
            )}
          </div>
        )}
      </div>
    </details>
  );

  const rows: { a: GlAccount; depth: number }[] = [];
  const walk = (a: GlAccount, depth: number) => {
    rows.push({ a, depth });
    for (const c of (gl.children.get(a.id) ?? []).sort((x, y) => x.code.localeCompare(y.code))) walk(c, depth + 1);
  };
  roots.forEach((r) => walk(r, 0));

  return (
    <div>
      <PageHeader
        module="finance"
        icon="accounts"
        title={t("دليل الحسابات والبنوك")}
        subtitle={t("اضغط «تعديل» بجانب أي بند أو بنك لتغيير اسمه. الأسماء مشتركة بين كل الشركات")}
      />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />

      {canEdit && (
        <Card title={t("إضافة بند أو بنك")} subtitle={t("اكتب الاسم فقط، والسيستم يختار الرقم")}>
          <form action={addSimpleAccount} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <Field label={t("النوع")}>
              <select name="kind" className={inputCls}>
                <option value="expense">{t("مصروف")}</option>
                <option value="revenue">{t("إيراد")}</option>
                <option value="bank">{t("بنك أو صندوق")}</option>
              </select>
            </Field>
            <Field label={t("الاسم") + " *"}><input name="name_ar" required className={inputCls} /></Field>
            <Field label={t("المجموعة (للمصروفات)")}>
              <select name="group_id" className={inputCls}>
                <option value="">{t("بدون مجموعة")}</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{accLabel(g, lang)}</option>)}
              </select>
            </Field>
            <SubmitButton className={`${btnCls} h-11 justify-center`}>{t("إضافة")}</SubmitButton>
          </form>
        </Card>
      )}
      <Card title={t("البنوك والصناديق")}>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {banks.map((a) => (
            <li key={a.id} className={`rounded-2xl border border-slate-200 p-4 ${a.is_active ? "" : "opacity-50"}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">{accLabel(a, lang)}</div>
                  <div className="num mt-1 text-xl font-extrabold text-slate-900">{money(rolledBalance(gl, totals, a))}</div>
                </div>
              </div>
              {canEdit && editor(a)}
            </li>
          ))}
        </ul>
      </Card>

      <Card title={t("بطاقات الدفع")} subtitle={t("تظهر في خانة «صُرف من» مع البنوك. نحفظ آخر 4 أرقام فقط")}>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <li key={c.id} className={`flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 ${c.is_active ? "" : "opacity-50"}`}>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900"><bdi>{c.name}</bdi></div>
                <div className="num text-sm text-slate-600" dir="ltr">{c.bank} •••• {c.last4}</div>
                {c.funded_from && <div className="truncate text-xs text-slate-500">{t("تُشحن من")} <bdi>{accLabel(gl.byId.get(c.funded_from), lang)}</bdi></div>}
              </div>
              {canEdit && (
                <form action={toggleCard}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="active" value={c.is_active ? "0" : "1"} />
                  <button className={btnSecondaryCls}>{c.is_active ? t("إيقاف") : t("تفعيل")}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {canEdit && (
          <details className="mt-4">
            <summary className={`${btnSecondaryCls} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{t("إضافة بطاقة")}</summary>
            <form action={addCard} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end">
              <Field label={t("الاسم على البطاقة") + " *"}><input name="name" required className={inputCls} /></Field>
              <Field label={t("آخر 4 أرقام") + " *"}><input name="last4" required dir="ltr" inputMode="numeric" maxLength={4} className={`${inputCls} num`} /></Field>
              <Field label={t("البنك")}><input name="bank" dir="ltr" placeholder="CBK" className={inputCls} /></Field>
              <Field label={t("الموظف حامل البطاقة")}>
                <select name="employee_id" className={inputCls}>
                  <option value="">—</option>
                  {(people ?? []).map((e) => <option key={e.id} value={e.id}>{lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar}</option>)}
                </select>
              </Field>
              <Field label={t("تُشحن من")}>
                <select name="funded_from" className={inputCls}>
                  <option value="">—</option>
                  {banks.filter((a) => a.is_postable && a.is_active).map((a) => <option key={a.id} value={a.id}>{accLabel(a, lang)}</option>)}
                </select>
              </Field>
              <SubmitButton className={`${btnCls} h-11 justify-center`}>{t("إضافة بطاقة")}</SubmitButton>
            </form>
          </details>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" pad={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3 text-start">{t("الحساب")}</th>
                  <th className="px-4 py-3 text-start">{t("النوع")}</th>
                  <th className="px-4 py-3 text-end">{t("الرصيد")}</th>
                  {canEdit && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ a, depth }) => {
                  const bal = rolledBalance(gl, totals, a);
                  return (
                    <tr key={a.id} className={`${depth === 0 ? "bg-emerald-50/40 font-bold" : !a.is_postable ? "font-semibold" : ""} ${a.is_active ? "" : "opacity-50"}`}>
                      <td className="px-4 py-2.5" style={{ paddingInlineStart: 16 + depth * 22 }}>
                        <span className="num me-2 text-slate-400">{a.code}</span>
                        {accLabel(a, lang)}
                        {a.suggested && <span className="ms-2"><Badge tone="indigo">{t("مقترح")}</Badge></span>}
                        {a.is_contra && <span className="ms-2"><Badge tone="violet">{t("مقابل")}</Badge></span>}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{t(TYPE_LABELS[a.type])}</td>
                      <td className={`num px-4 py-2.5 text-end ${bal < 0 ? "text-coral" : ""}`}>{bal ? money(bal) : "—"}</td>
                      {canEdit && (
                        <td className="px-4 py-2.5 text-end">
                          {editor(a)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {canEdit && (
          <Card title={t("إضافة متقدمة")} subtitle={t("يرث الحساب نوع الحساب الأب")}>
            <form action={addAccount} className="space-y-4">
              <Field label={t("الحساب الأب") + " *"}>
                <select name="parent_id" required className={inputCls}>
                  {gl.all
                    .filter((a) => !a.is_postable || !a.parent_id || a.code.length <= 2)
                    .map((a) => (
                      <option key={a.id} value={a.id}>{a.code} · {accLabel(a, lang)}</option>
                    ))}
                </select>
              </Field>
              <Field label={t("رمز الحساب") + " *"}>
                <input name="code" required className={`${inputCls} num`} placeholder="5601" />
              </Field>
              <Field label={t("الاسم بالعربية") + " *"}>
                <input name="name_ar" required className={inputCls} />
              </Field>
              <Field label={t("الاسم بالإنجليزية")}>
                <input name="name_en" dir="ltr" className={inputCls} />
              </Field>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" name="is_postable" defaultChecked className="h-4 w-4 accent-brand" />
                {t("حساب تفصيلي يقبل القيود")}
              </label>
              <SubmitButton className={btnCls}>{t("إضافة")}</SubmitButton>
            </form>
          </Card>
        )}
      </div>
    </div>
  );
}
