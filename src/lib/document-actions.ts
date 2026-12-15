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

  let file_path: string | null = null;
  let file_name: string | null = null;
  if (isFile(file)) {
    file_path = await uploadFile(supabase, company_id, `${entity_type}s/${entity_id}`, file);
    file_name = file.name;
  }
  const str = (k: string) => {
    const v = String(fd.get(k) ?? "").trim();
    return v === "" ? null : v;
  };
  const { error } = await supabase.from("documents").insert({
    company_id,
    entity_type,
    entity_id,
    doc_type: str("doc_type") ?? "أخرى",
    doc_no: str("doc_no"),
    issue_date: str("issue_date"),
    expiry_date: str("expiry_date"),
    notes: str("notes"),
    file_path,
    file_name,
    uploaded_by: ctx.profile.id,
  });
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
