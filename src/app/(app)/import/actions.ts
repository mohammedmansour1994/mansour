"use server";

import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { canImport, importFields, isKind, KINDS, norm, readWorkbook, type ImportKind, type Lookups, type PreviewRow } from "@/lib/import";
import type { T } from "@/lib/i18n";
import { readManpowerPdf } from "@/lib/manpower";
import { loadLookups } from "./data";

export type ImportState = {
  kind?: ImportKind;
  fileName?: string;
  rows?: PreviewRow[];
  unknownHeaders?: string[];
  missingRequired?: string[];
  error?: string;
  /** Workforce report only: active people in the system whose civil ID is not on the report. */
  notInSheet?: string[];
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
  const isPdf = kind === "manpower" && /\.pdf$/i.test(file.name);
  if (!isPdf && !/\.xlsx$/i.test(file.name)) return { kind, error: t("الملف يجب أن يكون بصيغة Excel ‏(.xlsx)") };
  if (file.size > 10 * 1024 * 1024) return { kind, error: t("حجم الملف أكبر من 10 ميغابايت") };

  const def = KINDS[kind];
  const supabase = await createClient();
  const look = await loadLookups(ctx);
  const cols = kind === "manpower" ? "id, company_id, civil_id, full_name_ar, status" : `id, company_id, ${def.key}`;
  const { data: have } = await supabase.from(def.table).select(cols).limit(50000);
  const haveRows = (have ?? []) as unknown as Record<string, string | null>[];
  const existing = new Map<string, string>();
  for (const r of haveRows) {
    const k = r[def.key];
    if (k) existing.set(`${r.company_id}|${norm(String(k))}`, String(r.id));
  }
  const company = String(fd.get("company") || "") || null;
  try {
    const res = isPdf
      ? await previewManpowerPdf(await file.arrayBuffer(), t, look, company, haveRows)
      : await readWorkbook(kind, await file.arrayBuffer(), t, look, company, existing);
    if (res.rows.length === 0) return { kind, fileName: file.name, ...res, error: t("لم يتم العثور على بيانات في الملف") };
    let notInSheet: string[] | undefined;
    if (kind === "manpower") {
      const onSheet = new Set(res.rows.map((r) => norm(String(r.data.civil_id ?? ""))));
      const companies = new Set(res.rows.map((r) => r.data.company_id));
      notInSheet = haveRows
        .filter((r) => r.status === "active" && companies.has(r.company_id) && !(r.civil_id && onSheet.has(norm(r.civil_id))))
        .filter((r) => !res.rows.some((x) => x.data.id === r.id))
        .map((r) => `${r.full_name_ar ?? ""}${r.civil_id ? ` (${r.civil_id})` : ""}`);
    }
    return { kind, fileName: file.name, ...res, notInSheet };
  } catch {
    return { kind, error: isPdf ? t("تعذّرت قراءة ملف PDF. ارفع كشف العمالة كما نزل من موقع القوى العاملة.") : t("تعذّرت قراءة الملف. تأكد أنه ملف Excel سليم بصيغة ‎.xlsx") };
  }
}

/** The workforce report as a PDF: match people by civil ID, then by name, inside the chosen company. */
async function previewManpowerPdf(
  file: ArrayBuffer,
  t: T,
  look: Lookups,
  company: string | null,
  haveRows: Record<string, string | null>[],
) {
  const { workers } = await readManpowerPdf(file);
  const comp = company ?? look.companies[0]?.id ?? null;
  const compName = look.companies.find((c) => c.id === comp)?.name ?? "";
  // A civil ID belongs to one person, so match it in every company; fall back to the exact name.
  const byCivil = new Map<string, Record<string, string | null>>();
  const byName = new Map<string, Record<string, string | null>>();
  for (const r of haveRows) {
    if (r.civil_id) byCivil.set(norm(r.civil_id), r);
    if (r.full_name_ar) byName.set(norm(r.full_name_ar), r);
  }
  const seen = new Set<string>();
  const rows: PreviewRow[] = workers.map((w) => {
    const errors: string[] = [];
    if (!comp) errors.push(t("الشركة مطلوبة"));
    if (seen.has(w.civil_id)) errors.push(`${t("مكرر في الملف")}: ${w.civil_id}`);
    seen.add(w.civil_id);
    const hit = byCivil.get(norm(w.civil_id)) ?? byName.get(norm(w.full_name_ar));
    const id = hit ? String(hit.id) : undefined;
    const data: PreviewRow["data"] = {
      company_id: hit?.company_id ?? comp,
      civil_id: w.civil_id,
      nationality: w.nationality || null,
      job_title: w.job_title || null,
      hire_date: w.hire_date,
      work_permit_expiry: w.work_permit_expiry,
      basic_salary: w.basic_salary,
    };
    // A person already in the system keeps their name and job type; the rest is refreshed from the report.
    if (id) data.id = id;
    else Object.assign(data, { full_name_ar: w.full_name_ar, job_type: w.is_driver ? "driver" : "admin", status: "active" });
    if (!w.full_name_ar) errors.push(`${t("الاسم الكامل (عربي)")}: ${t("مطلوب")}`);
    const show: Record<string, string> = {
      civil_id: w.civil_id,
      full_name_ar: w.full_name_ar,
      company_id: look.companies.find((c) => c.id === (hit?.company_id ?? comp))?.name ?? compName,
      nationality: w.nationality,
      job_title: w.job_title,
      hire_date: w.hire_date ?? "",
      work_permit_expiry: w.work_permit_expiry ?? "",
      basic_salary: w.basic_salary != null ? String(w.basic_salary) : "",
    };
    return { line: w.line, action: id ? "update" : "insert", data, show, errors } as PreviewRow;
  });
  return { rows, unknownHeaders: [] as string[], missingRequired: [] as string[] };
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
  const allowed = new Set([...importFields(kind).map((f) => f.name), ...Object.keys(def.defaults), "company_id"]);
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
      if (kind !== "vehicles" && data) {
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

  revalidatePath(kind === "vehicles" ? "/vehicles" : "/employees");
  revalidatePath("/");
  return { kind, done: { inserted, updated, failed } };
}
