import { getI18n } from "@/lib/i18n";
import { cardLabel, getCards } from "@/lib/cards";
import { accLabel, type GlAccount } from "@/lib/gl";
import { inputCls } from "./ui";

/** Where the money comes from: a cash box, a bank account, or a payment card. */
export async function PaySource({ name, accounts, defaultValue, others = [] }: { name: string; accounts: GlAccount[]; defaultValue?: string; others?: GlAccount[] }) {
  const { t, lang } = await getI18n();
  const cards = (await getCards()).filter((c) => c.is_active || c.id === defaultValue);
  const list = (rows: GlAccount[]) => rows.map((a) => <option key={a.id} value={a.id}>{a.code} · {accLabel(a, lang)}</option>);
  return (
    <select name={name} required defaultValue={defaultValue} className={inputCls}>
      <optgroup label={t("البنوك والصناديق")}>{list(accounts)}</optgroup>
      {cards.length > 0 && (
        <optgroup label={t("البطاقات")}>{cards.map((c) => <option key={c.id} value={c.id}>{cardLabel(c)}</option>)}</optgroup>
      )}
      {others.length > 0 && <optgroup label={t("أخرى")}>{list(others)}</optgroup>}
    </select>
  );
}
