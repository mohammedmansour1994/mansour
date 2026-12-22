import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { openCompany } from "@/app/select-company/actions";
import { SubmitButton } from "./SubmitButton";
import { CompanyLogo } from "./CompanyLogo";

type Table = "employees" | "journal_entries" | "vouchers" | "payment_requests" | "driver_groups" | "vehicles" | "invoices" | "fixed_assets";

/** A link (from a notification, say) to a record of another company: offer to open that company. Otherwise "not found". */
export async function RecordElsewhere({ table, id, back }: { table: Table; id: string; back: string }) {
  const ctx = await getCtx();
  const { t, lang } = await getI18n();
  const supabase = await createClient({ allCompanies: true });
  const { data } = await supabase.from(table).select("company_id").eq("id", id).maybeSingle();
  const c = data && ctx.allCompanies.find((x) => x.id === data.company_id && x.id !== ctx.company?.id);
  if (!c) notFound();
  return (
    <form action={openCompany} className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-4 p-8 text-center">
      <input type="hidden" name="company" value={c.id} />
      <input type="hidden" name="back" value={back} />
      <CompanyLogo id={c.id} className="h-20 w-20" />
      <div>
        <h1 className="text-lg font-bold text-slate-900">{t("هذا السجل تابع لشركة أخرى")}</h1>
        <p className="mt-1 text-sm text-slate-500">{lang === "en" ? c.name_en || c.name : c.name}</p>
      </div>
      <SubmitButton>{t("افتح الشركة واعرض السجل")}</SubmitButton>
    </form>
  );
}
