import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountTotals, isoDate } from "@/lib/gl";
import { deletedPairs } from "@/lib/entry-edit";

export type AccLine = {
  id: string; debit: number; credit: number; description: string | null; account_id: string;
  journal_entries: { id: string; entry_no: number; entry_date: string; description: string; source: string; source_id: string | null; status: string; reverses_entry_id: string | null; reference: string | null };
  parties: { name: string; name_en: string | null } | null;
  employees: { full_name_ar: string; full_name_en: string | null } | null;
};

export function dayBefore(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return isoDate(d);
}

/** Every posted movement of the given accounts between two dates (deleted entries are left out), in order, with the balance before them (debit minus credit). */
export async function accountLines(supabase: SupabaseClient, company: string | undefined, accounts: string[], from: string, to: string) {
  if (!accounts.length || !company) return { opening: 0, lines: [] as AccLine[], cut: false };
  const MAX = 5000;
  const load = async () => {
    const out: AccLine[] = [];
    for (let at = 0; at < MAX; at += 1000) {
      const { data, error } = await supabase
        .from("journal_lines")
        .select("id, debit, credit, description, account_id, journal_entries!inner(id, entry_no, entry_date, description, source, source_id, status, reverses_entry_id, reference), parties(name, name_en), employees(full_name_ar, full_name_en)")
        .in("account_id", accounts)
        .eq("journal_entries.company_id", company)
        .in("journal_entries.status", ["posted", "reversed"])
        .gte("journal_entries.entry_date", from)
        .lte("journal_entries.entry_date", to)
        .order("id")
        .range(at, at + 999);
      if (error) throw new Error(error.message);
      out.push(...((data ?? []) as unknown as AccLine[]));
      if ((data ?? []).length < 1000) break;
    }
    return out;
  };
  const [before, lines] = await Promise.all([accountTotals(supabase, company, null, dayBefore(from)), load()]);
  lines.sort((a, b) => a.journal_entries.entry_date.localeCompare(b.journal_entries.entry_date) || a.journal_entries.entry_no - b.journal_entries.entry_no);
  const opening = accounts.reduce((s, id) => s + (before.get(id)?.debit ?? 0) - (before.get(id)?.credit ?? 0), 0);
  const gone = deletedPairs(lines.map((l) => l.journal_entries));
  return { opening, lines: lines.filter((l) => !gone.has(l.journal_entries.id)), cut: lines.length >= MAX };
}
