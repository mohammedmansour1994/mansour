import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { TYPE_LABELS, accLabel, accountTotals, loadGl, rolledBalance, sp1, todayIso, type GlAccount } from "@/lib/gl";
import { Badge, Card, Field, Flash, PageHeader, btnCls, inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { addAccount, toggleAccount } from "../actions";

export default async function AccountsPage({ searchParams }: PageProps<"/finance/accounts">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, money } = await getI18n();
  const supabase = await createClient();
  const [gl, totals] = await Promise.all([loadGl(supabase), accountTotals(supabase, null, null, todayIso())]);
  const roots = gl.all.filter((a) => !a.parent_id).sort((a, b) => a.sort - b.sort);
  const canEdit = ctx.can("finance", "edit");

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
        title={t("دليل الحسابات")}
        subtitle={t("شجرة الحسابات مع الأرصدة المرحّلة حتى اليوم لكل الشركات")}
      />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />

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
                          {a.is_postable && (
                            <form action={toggleAccount}>
                              <input type="hidden" name="id" value={a.id} />
                              <input type="hidden" name="active" value={a.is_active ? "0" : "1"} />
                              <button className="text-xs font-medium text-slate-500 hover:text-brand">
                                {a.is_active ? t("إيقاف") : t("تفعيل")}
                              </button>
                            </form>
                          )}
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
          <Card title={t("إضافة حساب")} subtitle={t("يرث الحساب نوع الحساب الأب")}>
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
