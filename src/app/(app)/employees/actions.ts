"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { EMPLOYEE_SECTIONS, rowFromForm } from "@/lib/fields";

export async function createEmployee(fd: FormData) {
  const ctx = await requirePerm("hr", "create");
  const supabase = await createClient();
  const row = rowFromForm(EMPLOYEE_SECTIONS, fd);
  const { data, error } = await supabase.from("employees").insert(row).select("id").single();
  if (error) redirect(`/employees/new?error=${encodeURIComponent(error.message)}`);
  if (row.group_id)
    await supabase.from("group_history").insert({ employee_id: data.id, group_id: row.group_id, moved_by: ctx.profile.id });
  revalidatePath("/employees");
  redirect(`/employees/${data.id}?ok=1`);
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
