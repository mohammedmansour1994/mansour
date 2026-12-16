"use server";

import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { canImport, importFields, isKind, KINDS, norm, readWorkbook, type ImportKind, type PreviewRow } from "@/lib/import";
import { loadLookups } from "./data";

export type ImportState = {
  kind?: ImportKind;
  fileName?: string;
  rows?: PreviewRow[];
  unknownHeaders?: string[];
  missingRequired?: string[];
  error?: string;
  done?: { inserted: number; updated: number; failed: { line: number; error: string }[] };
};

/** Step 1: read the uploaded sheet and show what will happen, without saving anything. */
export async function previewImport(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const { t } = await getI18n();
  const kind = fd.get("kind");
  if (!isKind(kind)) return { error: t("اختر نوع البيانات") };
  const ctx = await getCtx();
  if (!canImport(ctx, kind)) return { kind, error: t("لا تملك صلاحية لهذا الإجراء.") };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { kind, error: t("اختر ملف Excel أولاً") };
  if (!/\.xlsx$/i.test(file.name)) return { kind, error: t("الملف يجب أن يكون بصيغة Excel ‏(.xlsx)") };
  if (file.size > 10 * 1024 * 1024) return { kind, error: t("حجم الملف أكبر من 10 ميغابايت") };

  const def = KINDS[kind];
  const supabase = await createClient();
  const look = await loadLookups(ctx);
  const { data: have } = await supabase.from(def.table).select(`id, company_id, ${def.key}`).limit(50000);
  const existing = new Map<string, string>();
  for (const r of (have ?? []) as unknown as Record<string, string | null>[]) {
    const k = r[def.key];
    if (k) existing.set(`${r.company_id}|${norm(String(k))}`, String(r.id));
  }
  const company = String(fd.get("company") || "") || null;
  try {
    const res = await readWorkbook(kind, await file.arrayBuffer(), t, look, company, existing);
    if (res.rows.length === 0) return { kind, fileName: file.name, ...res, error: t("لم يتم العثور على بيانات في الملف") };
    return { kind, fileName: file.name, ...res };
  } catch {
    return { kind, error: t("تعذّرت قراءة الملف. تأكد أنه ملف Excel سليم بصيغة ‎.xlsx") };
  }
}

/** Step 2: save the rows that passed the checks. Rows without problems only; the database still applies every permission. */
export async function commitImport(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const { t } = await getI18n();
  const kind = fd.get("kind");
  if (!isKind(kind)) return { error: t("اختر نوع البيانات") };
  const ctx = await getCtx();
  const def = KINDS[kind];
  let rows: PreviewRow[] = [];
  try {
    rows = JSON.parse(String(fd.get("rows") || "[]"));
  } catch {
    return { kind, error: t("تعذّرت قراءة الملف. تأكد أنه ملف Excel سليم بصيغة ‎.xlsx") };
  }
  const allowed = new Set([...importFields(kind).map((f) => f.name), "company_id"]);
  const clean = (d: PreviewRow["data"]) => Object.fromEntries(Object.entries(d).filter(([k]) => allowed.has(k)));
  const ok = rows.filter((r) => r.errors.length === 0);
  const inserts = ok.filter((r) => r.action === "insert");
  const updates = ok.filter((r) => r.action === "update" && r.data.id);
  if (inserts.length && !ctx.can(def.module, "create")) return { kind, error: t("لا تملك صلاحية لهذا الإجراء.") };
  if (updates.length && !ctx.can(def.module, "edit")) return { kind, error: t("لا تملك صلاحية لهذا الإجراء.") };

  const supabase = await createClient();
  const failed: { line: number; error: string }[] = [];
  let inserted = 0;
  let updated = 0;

  for (let i = 0; i < inserts.length; i += 200) {
    const chunk = inserts.slice(i, i + 200);
    const { data, error } = await supabase.from(def.table).insert(chunk.map((r) => clean(r.data))).select("id");
    if (error) {
      // one bad row fails the batch: retry row by row to save the good ones
      for (const r of chunk) {
        const { error: e1 } = await supabase.from(def.table).insert(clean(r.data));
        if (e1) failed.push({ line: r.line, error: e1.message });
        else inserted++;
      }
    } else {
      inserted += data?.length ?? chunk.length;
      // keep the group history that the single "add employee" form also writes
      if (kind === "employees" && data) {
        const hist = data
          .map((d, j) => ({ employee_id: d.id as string, group_id: chunk[j]?.data.group_id as string | null, moved_by: ctx.profile.id }))
          .filter((h) => h.group_id);
        if (hist.length) await supabase.from("group_history").insert(hist);
      }
    }
  }
  for (const r of updates) {
    const { error } = await supabase.from(def.table).update(clean(r.data)).eq("id", String(r.data.id));
    if (error) failed.push({ line: r.line, error: error.message });
    else updated++;
  }

  revalidatePath(kind === "employees" ? "/employees" : "/vehicles");
  revalidatePath("/");
  return { kind, done: { inserted, updated, failed } };
}
