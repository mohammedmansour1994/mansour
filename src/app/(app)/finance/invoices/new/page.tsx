import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { accLabel, loadGl, sp1, todayIso } from "@/lib/gl";
import { PAY_METHODS } from "@/lib/spend";
import { scanLabels } from "@/lib/invoices";
import { PageHeader } from "@/components/ui";
import { InvoiceForm } from "@/components/InvoiceForm";

export default async function NewInvoicePage({ searchParams }: PageProps<"/finance/invoices/new">) {
  const ctx = await requirePerm("finance", "create");
  const sp = await searchParams;
  const { t, lang, locale } = await getI18n();
  const supabase = await createClient();
  const [gl, { data: parties }, { data: recent }] = await Promise.all([
    loadGl(supabase),
    supabase.from("parties").select("id, name, name_en").eq("is_active", true).order("name"),
    supabase.from("invoices").select("party_id, direction, account_id").not("account_id", "is", null).order("created_at", { ascending: false }).limit(500),
  ]);
  const today = todayIso();
  const thisYear = Number(today.slice(0, 4));
  const y = Number(sp1(sp, "year")), m = Number(sp1(sp, "month"));
  const partyLabel = (p: { name: string; name_en: string | null }) => (lang === "en" ? p.name_en || p.name : p.name);
  const list = (type: "expense" | "revenue") =>
    gl.postable
      .filter((a) => a.type === type)
      .map((a) => {
        const owner = (parties ?? []).find((p) => (a.code === "4100" && p.name === "طلبات") || (a.code === "4200" && p.name === "كيتا"));
        return { value: a.id, label: accLabel(a, lang), match: owner && partyLabel(owner) };
      });

  const active = new Set(gl.postable.map((a) => a.id));
  const lastAccount: Record<string, string> = {};
  for (const r of recent ?? []) if (active.has(r.account_id)) lastAccount[r.direction + r.party_id] ??= r.account_id;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader module="finance" icon="receipt" title={t("إضافة فاتورة")} subtitle={t("احفظ الفاتورة بصورتها ومبلغها تحت شهرها، وارجع لها في أي وقت")} />
      <InvoiceForm
        parties={(parties ?? []).map((p) => ({ value: p.id, label: partyLabel(p) }))}
        accounts={{ purchase: list("expense"), sales: list("revenue") }}
        lastAccount={lastAccount}
        cash={gl.postable.filter((a) => a.is_cash).map((a) => ({ value: a.id, label: accLabel(a, lang) }))}
        methods={Object.entries(PAY_METHODS).map(([value, l]) => ({ value, label: t(l) }))}
        canPay={{ purchase: ctx.profile.role === "gm", sales: ctx.has("voucher.issue") }}
        months={Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(locale, { month: "long" }))}
        years={Array.from({ length: thisYear - 2009 + 1 }, (_, i) => thisYear + 1 - i)}
        initial={{
          direction: sp1(sp, "dir") === "sales" ? "sales" : "purchase",
          year: y >= 2010 && y <= thisYear + 1 ? y : thisYear,
          month: m >= 1 && m <= 12 ? m : Number(today.slice(5, 7)),
          party: sp1(sp, "party"),
        }}
        today={today}
        canAddParty={ctx.has("coa.manage")}
        scan={scanLabels(t)}
        L={{
          purchase: t("فاتورة علينا"), purchaseHint: t("من مورد أو جهة: مصروف ندفعه"),
          sales: t("فاتورة لنا"), salesHint: t("لعميل أو منصة: مبلغ نحصّله"),
          customer: t("العميل أو المنصة") + " *", supplier: t("المورد أو الجهة") + " *",
          choose: t("اختر…"), newParty: t("إضافة اسم جديد"), newName: t("الاسم") + " *", phone: t("الهاتف"),
          month: t("شهر الفاتورة") + " *", year: t("السنة") + " *", amount: t("المبلغ (د.ك)") + " *",
          reference: t("رقم الفاتورة"), date: t("تاريخ الفاتورة") + " *", due: t("تاريخ الاستحقاق"), description: t("البيان"),
          useLines: t("كتابة بنود الفاتورة بالتفصيل"), item: t("البند"), qty: t("الكمية"), price: t("السعر"), addLine: t("إضافة بند"), total: t("الإجمالي"), remove: t("حذف"),
          scan: t("صورة الفاتورة"),
          post: t("تسجيل الفاتورة في الحسابات"),
          postHint: t("السيستم يعمل القيد لوحده. أزل العلامة إذا كانت فاتورة قديمة للحفظ فقط أو سبق تسجيلها."),
          revenueAccount: t("بند الإيراد") + " *", expenseAccount: t("بند المصروف") + " *",
          later: t("آجل، تُدفع لاحقاً"), payNow: t("ادفع الآن"), collectNow: t("استلمت المبلغ"), fromAccount: t("من حساب"), toAccount: t("إلى حساب"), method: t("طريقة الدفع"),
          save: t("حفظ الفاتورة"), saving: t("جارٍ الحفظ…"),
        }}
      />
    </div>
  );
}
