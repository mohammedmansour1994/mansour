"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { isFile, uploadFile, BUCKET } from "@/lib/storage";

export async function addDocument(fd: FormData) {
  const ctx = await getCtx();
  if (!ctx.can("documents", "create")) throw new Error("لا تملك صلاحية إضافة مستندات");
  const supabase = await createClient();

  const entity_type = String(fd.get("entity_type"));
  const entity_id = String(fd.get("entity_id"));
  const company_id = String(fd.get("company_id"));
  const back = String(fd.get("back") ?? "/documents");
  const file = fd.get("file");

  const str = (k: string) => {
    const v = String(fd.get(k) ?? "").trim();
    return v === "" ? null : v;
  };
  // one document row per uploaded file (several pages or photos can be picked at once)
  const files = fd.getAll("file").filter(isFile).slice(0, 20);
  const base = {
    company_id,
    entity_type,
    entity_id,
    doc_type: str("doc_type") ?? "أخرى",
    doc_no: str("doc_no"),
    issue_date: str("issue_date"),
    expiry_date: str("expiry_date"),
    notes: str("notes"),
    uploaded_by: ctx.profile.id,
  };
  const rows: (typeof base & { file_path: string | null; file_name: string | null })[] = [];
  for (const file of files) {
    if (file.size > 15 * 1024 * 1024) throw new Error(`الملف ${file.name} أكبر من 15 ميغابايت`);
    rows.push({ ...base, file_path: await uploadFile(supabase, company_id, `${entity_type}s/${entity_id}`, file), file_name: file.name });
  }
  if (rows.length === 0) rows.push({ ...base, file_path: null, file_name: null });
  const { error } = await supabase.from("documents").insert(rows);
  if (error) throw new Error(error.message);
  revalidatePath(back);
}

export async function deleteDocument(fd: FormData) {
  const ctx = await getCtx();
  if (!ctx.can("documents", "delete")) throw new Error("لا تملك صلاحية الحذف");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const back = String(fd.get("back") ?? "/documents");
  const { data: doc } = await supabase.from("documents").select("file_path").eq("id", id).single();
  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if (doc?.file_path) await supabase.storage.from(BUCKET).remove([doc.file_path]);
  revalidatePath(back);
}
