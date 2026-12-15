import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const BUCKET = "files";

/** Upload a file under "<company_id>/<folder>/..." and return its storage path. */
export async function uploadFile(
  supabase: SupabaseClient,
  companyId: string,
  folder: string,
  file: File,
): Promise<string> {
  const ext = (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${companyId}/${folder}/${crypto.randomUUID()}.${ext || "bin"}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || undefined,
    upsert: false,
  });
  if (error) throw new Error("فشل رفع الملف: " + error.message);
  return path;
}

/** Signed (temporary) links for private files, valid 1 hour. */
export async function signedUrls(supabase: SupabaseClient, paths: string[]) {
  const map = new Map<string, string>();
  const clean = paths.filter(Boolean);
  if (clean.length === 0) return map;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(clean, 3600);
  for (const d of data ?? []) if (d.path && d.signedUrl) map.set(d.path, d.signedUrl);
  return map;
}

export function isFile(v: FormDataEntryValue | null): v is File {
  return typeof v === "object" && v !== null && "size" in v && (v as File).size > 0;
}
