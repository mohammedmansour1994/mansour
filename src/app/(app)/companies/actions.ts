"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";

const s = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
};

export async function saveCompany(fd: FormData) {
  await requirePerm("admin", "edit");
  const supabase = await createClient();
  const id = s(fd, "id");
  const row = { name: s(fd, "name"), name_en: s(fd, "name_en"), cr_number: s(fd, "cr_number"), notes: s(fd, "notes") };
  const { error } = id
    ? await supabase.from("companies").update(row).eq("id", id)
    : await supabase.from("companies").insert({ ...row, is_parent: false });
  if (error) redirect(`/companies?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/", "layout");
  redirect(id ? `/companies/${id}?ok=1` : "/companies?ok=1");
}
