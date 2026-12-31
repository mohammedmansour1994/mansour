"use server";

import { revalidatePath } from "next/cache";
import { requirePerm } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";

type Input = { statement: string; period: string; row: string; body: string; critical: boolean };

/** Leaves a comment on one figure of a statement, for everyone who can open the company's finance. */
export async function addComment(x: Input): Promise<{ error?: string }> {
  const ctx = await requirePerm("finance", "view");
  const t = await getT();
  const body = String(x.body ?? "").trim();
  if (!body) return { error: t("اكتب التعليق أولاً.") };
  if (body.length > 1000) return { error: t("التعليق طويل. الحد الأقصى 1000 حرف.") };
  const supabase = await createClient();
  const { error } = await supabase.from("statement_comments").insert({ company_id: ctx.company!.id, statement: x.statement, period: x.period, row_key: x.row, body, critical: !!x.critical });
  if (error) return { error: t("تعذّر حفظ التعليق. حاول مرة أخرى.") };
  revalidatePath("/finance/statements");
  return {};
}

/** People remove their own comments; the database refuses anyone else's. */
export async function removeComment(id: string): Promise<{ error?: string }> {
  await requirePerm("finance", "view");
  const t = await getT();
  const supabase = await createClient();
  const { data, error } = await supabase.from("statement_comments").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: t("تعذّر حذف التعليق. حاول مرة أخرى.") };
  revalidatePath("/finance/statements");
  return {};
}
