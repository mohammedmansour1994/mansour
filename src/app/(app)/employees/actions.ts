"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { EMPLOYEE_SECTIONS, rowFromForm } from "@/lib/fields";
import { BUCKET, isFile, uploadFile } from "@/lib/storage";

type Sb = Awaited<ReturnType<typeof createClient>>;

/** Store a personal photo under "<company>/employees/<id>/" and point photo_path at it. Returns an error text or null. */
async function savePhoto(supabase: Sb, id: string, companyId: string, file: FormDataEntryValue | null, old?: string | null) {
  if (!isFile(file)) return null;
  if (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp|gif|heic)$/i.test(file.name)) return "الصورة يجب أن تكون ملف صورة (JPG أو PNG)";
  if (file.size > 5 * 1024 * 1024) return "حجم الصورة أكبر من 5 ميغابايت";
  try {
    const path = await uploadFile(supabase, companyId, `employees/${id}`, file);
    const { error } = await supabase.from("employees").update({ photo_path: path }).eq("id", id);
    if (error) return error.message;
    if (old && old !== path) await supabase.storage.from(BUCKET).remove([old]);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

export async function createEmployee(fd: FormData) {
  const ctx = await requirePerm("hr", "create");
  const supabase = await createClient();
  const row = rowFromForm(EMPLOYEE_SECTIONS, fd);
  const { data, error } = await supabase.from("employees").insert(row).select("id").single();
  if (error) redirect(`/employees/new?error=${encodeURIComponent(error.message)}`);
  if (row.group_id)
    await supabase.from("group_history").insert({ employee_id: data.id, group_id: row.group_id, moved_by: ctx.profile.id });
  const perr = await savePhoto(supabase, data.id, String(row.company_id), fd.get("photo"));
  revalidatePath("/employees");
  redirect(`/employees/${data.id}?${perr ? `error=${encodeURIComponent(perr)}` : "ok=1"}`);
}

export async function updateEmployee(fd: FormData) {
  const ctx = await requirePerm("hr", "edit");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const row = rowFromForm(EMPLOYEE_SECTIONS, fd);
  const { data: before } = await supabase.from("employees").select("group_id").eq("id", id).single();
  const { error } = await supabase.from("employees").update(row).eq("id", id);
  if (error) redirect(`/employees/${id}?error=${encodeURIComponent(error.message)}`);
  if (before && before.group_id !== row.group_id)
    await supabase.from("group_history").insert({ employee_id: id, group_id: row.group_id, moved_by: ctx.profile.id });
  revalidatePath(`/employees/${id}`);
  redirect(`/employees/${id}?ok=1`);
}

export async function deleteEmployee(fd: FormData) {
  await requirePerm("hr", "delete");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.from("employees").delete().eq("id", id);
  if (error) redirect(`/employees/${id}?error=${encodeURIComponent("لا يمكن الحذف: " + error.message)}`);
  revalidatePath("/employees");
  redirect("/employees");
}

export async function setEmployeePhoto(fd: FormData) {
  await requirePerm("hr", "edit");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { data: emp } = await supabase.from("employees").select("company_id, photo_path").eq("id", id).single();
  if (!emp) redirect("/employees");
  const err = isFile(fd.get("photo"))
    ? await savePhoto(supabase, id, emp.company_id, fd.get("photo"), emp.photo_path)
    : "اختر صورة أولاً";
  revalidatePath(`/employees/${id}`);
  revalidatePath("/employees");
  redirect(`/employees/${id}?${err ? `error=${encodeURIComponent(err)}` : "ok=1"}`);
}

export async function removeEmployeePhoto(fd: FormData) {
  await requirePerm("hr", "edit");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { data: emp } = await supabase.from("employees").select("photo_path").eq("id", id).single();
  await supabase.from("employees").update({ photo_path: null }).eq("id", id);
  if (emp?.photo_path) await supabase.storage.from(BUCKET).remove([emp.photo_path]);
  revalidatePath(`/employees/${id}`);
  redirect(`/employees/${id}?ok=1`);
}
