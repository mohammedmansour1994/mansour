import { getI18n } from "@/lib/i18n";
import { SOURCE_LABELS, naturalBalance, type AccType } from "@/lib/gl";
import type { AccLine } from "@/lib/account-lines";
import { round3 } from "@/lib/invoices";
import { getCtx } from "@/lib/auth";
import { deleteEntryHref, editEntryHref } from "@/lib/entry-edit";
import { ReportTable, type RRow } from "./ReportTable";

/** Movement of an account (or a group of accounts) with a running balance. */
export async function AccountMovement({ name, type, opening, lines, from, cash, accounts }: {
  name: string; type: AccType; opening: number; lines: AccLine[]; from: string;
  /** Cash accounts say "in / out" instead of "debit / credit". */
  cash?: boolean;
  /** Shown as a column when the movement covers more than one account. */
  accounts?: Map<string, string>;
}) {
  const { t, lang } = await getI18n();
  const ctx = await getCtx();
  let bal = opening, dr = 0, cr = 0;
  const signed = (n: number) => round3(naturalBalance(type, Math.max(n, 0), Math.max(-n, 0)));
  const rows: RRow[] = [{ id: "open", strong: true, cells: { no: "", date: from, desc: t("رصيد افتتاحي"), bal: signed(opening) } }];
  for (const l of lines) {
    const e = l.journal_entries;
    dr += Number(l.debit);
    cr += Number(l.credit);
    bal += Number(l.debit) - Number(l.credit);
    const who = l.parties ? (lang === "en" ? l.parties.name_en || l.parties.name : l.parties.name) : l.employees ? (lang === "en" ? l.employees.full_name_en || l.employees.full_name_ar : l.employees.full_name_ar) : "";
    rows.push({
      id: l.id,
      href: `/finance/journal/${e.id}`,
      edit: editEntryHref(ctx, e),
      del: deleteEntryHref(ctx, e),
      cells: {
        no: `#${e.entry_no}`, date: e.entry_date, src: t(SOURCE_LABELS[e.source] ?? e.source), desc: l.description || e.description, who, acc: accounts?.get(l.account_id) ?? "",
        dr: Number(l.debit) || null, cr: Number(l.credit) || null, bal: signed(round3(bal)),
      },
    });
  }
  return (
    <ReportTable
      name={name}
      columns={[
        { key: "no", label: t("القيد") }, { key: "date", label: t("التاريخ"), type: "ltr" }, { key: "src", label: t("المصدر") }, { key: "desc", label: t("البيان") }, { key: "who", label: t("الاسم") },
        ...(accounts ? [{ key: "acc", label: t("الحساب") }] : []),
        { key: "dr", label: cash ? t("داخل") : t("مدين"), type: "money" }, { key: "cr", label: cash ? t("خارج") : t("دائن"), type: "money" }, { key: "bal", label: t("الرصيد"), type: "money" },
      ]}
      rows={rows}
      totals={{ no: t("الإجمالي"), dr: round3(dr), cr: round3(cr), bal: signed(round3(bal)) }}
    />
  );
}
