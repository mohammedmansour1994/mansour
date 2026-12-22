import { getI18n } from "@/lib/i18n";
import { Icon } from "./Icon";
import { btnSecondaryCls } from "./ui";

type Due = { reference: string | null; serial: string; due_date: string | null; invoice_date: string; left_amount: number };

/** The number as WhatsApp wants it: digits with the country code; an 8-digit number is a Kuwaiti one. */
export function waNumber(phone: string | null) {
  const d = (phone ?? "").replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/\D/g, "").replace(/^00/, "");
  return d.length === 8 ? `965${d}` : d.length >= 10 && !d.startsWith("0") ? d : "";
}

/** Opens a ready payment reminder in WhatsApp or email. The person reads it and sends it: nothing goes out from here. */
export async function Reminder({ name, phone, email, company, invoices }: { name: string; phone: string | null; email: string | null; company: string; invoices: Due[] }) {
  const { t, money, date } = await getI18n();
  if (!invoices.length) return null;
  const total = invoices.reduce((s, i) => s + Number(i.left_amount), 0);
  const list = invoices.slice(0, 15).map((i) => `• ${i.reference || i.serial}: ${money(i.left_amount)} (${t("تستحق")} ${date(i.due_date ?? i.invoice_date)})`);
  const text = [
    `${t("السادة")} ${name}،`, `${t("نذكّركم بالمبلغ المستحق لـ")} ${company}: ${money(total)}`, ...list,
    ...(invoices.length > 15 ? [`… +${invoices.length - 15}`] : []), t("نرجو السداد، ولو تم السداد نرجو إرسال صورة التحويل. شكراً لكم."),
  ].join("\n");
  const wa = waNumber(phone);
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <a href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={btnSecondaryCls}><Icon name="chat" className="h-4 w-4 text-emerald-600" /> {t("تذكير بالسداد على واتساب")}</a>
      {email && <a href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`${t("تذكير بالسداد")} - ${company}`)}&body=${encodeURIComponent(text)}`} className={btnSecondaryCls}><Icon name="mail" className="h-4 w-4" /> {t("تذكير بالإيميل")}</a>}
      {!wa && <span className="text-xs text-slate-500">{t("رقم الهاتف غير مسجل، هتختار جهة الاتصال من واتساب.")}</span>}
    </div>
  );
}
