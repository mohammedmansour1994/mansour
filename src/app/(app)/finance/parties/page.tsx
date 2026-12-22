import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getI18n } from "@/lib/i18n";
import { sp1 } from "@/lib/gl";
import { PARTY_KINDS } from "@/lib/spend";
import { Card, Field, Flash, Kpi, PageHeader, btnCls, inputCls } from "@/components/ui";
import { DataTable } from "@/components/DataTable";
import { SubmitButton } from "@/components/SubmitButton";
import { saveParty } from "../spend-actions";

/** Suppliers, platforms, landlords, customers: the "party" side of receivables and payables. */
export default async function PartiesPage({ searchParams }: PageProps<"/finance/parties">) {
  const ctx = await getCtx();
  if (!ctx.can("finance", "view") && !ctx.has("pr.create")) redirect("/");
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const supabase = await createClient();
  const { data } = await supabase.from("parties").select("*").order("name");
  const canEdit = ctx.has("coa.manage");
  const rows = (data ?? []).map((p) => ({
    id: p.id,
    name: lang === "en" ? p.name_en || p.name : p.name,
    kind: p.kind,
    phone: p.phone ?? "",
    email: p.email ?? "",
    cr: p.cr_number ?? "",
    iban: p.iban ?? "",
    status: p.is_active ? "active" : "inactive",
    ledger: ctx.has("ledger.view") ? t("كشف الحساب") : "",
    invoice: t("إضافة فاتورة"),
  }));
  const kinds = Object.fromEntries(
    Object.entries(PARTY_KINDS).map(([k, v]) => [k, { label: t(v), tone: ({ supplier: "blue", platform: "violet", customer: "green", landlord: "amber" } as const)[k as "supplier"] ?? ("slate" as const) }]),
  );
  const count = (k: string) => rows.filter((r) => r.kind === k).length;

  return (
    <div>
      <PageHeader module="finance" icon="party" title={t("العملاء والموردون والمنصات")} subtitle={t("الجهات التي تُسجَّل عليها الذمم الدائنة والمدينة")} />
      <Flash ok={sp1(sp, "ok") || undefined} error={sp1(sp, "error") || undefined} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi module="finance" icon="party" label={t("إجمالي الأطراف")} value={rows.length} />
        <Kpi module="finance" icon="wallet" label={t("موردون")} value={count("supplier")} />
        <Kpi module="finance" icon="vehicles" label={t("منصات توصيل")} value={count("platform")} />
        <Kpi module="finance" icon="companies" label={t("مؤجرون وجهات أخرى")} value={rows.length - count("supplier") - count("platform")} />
      </div>
      {canEdit && (
        <form action={saveParty}>
          <Card title={t("إضافة عميل أو مورد")}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Field label={t("الاسم") + " *"}><input name="name" required className={inputCls} /></Field>
              <Field label={t("الاسم بالإنجليزية")}><input name="name_en" dir="ltr" className={inputCls} /></Field>
              <Field label={t("النوع")}>
                <select name="kind" className={inputCls}>
                  {Object.entries(PARTY_KINDS).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}
                </select>
              </Field>
              <Field label={t("الشركة")}>
                <select name="company_id" className={inputCls}>
                  <option value="">{t("مشترك بين كل الشركات")}</option>
                  {ctx.companies.map((c) => <option key={c.id} value={c.id}>{lang === "en" ? c.name_en || c.name : c.name}</option>)}
                </select>
              </Field>
              <Field label={t("الهاتف")}><input name="phone" dir="ltr" className={inputCls} /></Field>
              <Field label={t("البريد الإلكتروني")}><input name="email" type="email" dir="ltr" className={inputCls} /></Field>
              <Field label={t("السجل التجاري")}><input name="cr_number" dir="ltr" className={inputCls} /></Field>
              <Field label={t("رقم الآيبان")}><input name="iban" dir="ltr" className={inputCls} /></Field>
              <Field label={t("ملاحظات")}><input name="notes" className={inputCls} /></Field>
            </div>
            <div className="mt-4 flex justify-end">
              <SubmitButton className={btnCls}>{t("إضافة")}</SubmitButton>
            </div>
          </Card>
        </form>
      )}
      <DataTable
        lang={lang}
        exportName="parties"
        rows={rows}
        columns={[
          { key: "name", label: t("الاسم"), bold: true },
          { key: "kind", label: t("النوع"), type: "badge", badges: kinds },
          { key: "phone", label: t("الهاتف"), type: "ltr" },
          { key: "email", label: t("البريد الإلكتروني"), type: "ltr" },
          { key: "cr", label: t("السجل التجاري"), type: "ltr" },
          { key: "iban", label: t("رقم الآيبان"), type: "ltr" },
          ...(ctx.has("ledger.view") ? [{ key: "ledger", label: t("الحساب"), href: "/finance/ledgers/party/{id}" }] : []),
          ...(ctx.can("finance", "create") ? [{ key: "invoice", label: t("فاتورة"), href: "/finance/invoices/new?party={id}" }] : []),
        ]}
        filters={[{ key: "kind", label: t("النوع"), options: Object.entries(PARTY_KINDS).map(([value, l]) => ({ value, label: t(l) })) }]}
      />
    </div>
  );
}
