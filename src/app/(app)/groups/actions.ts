"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";

const s = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
};

function groupRow(fd: FormData) {
  return {
    name: s(fd, "name"),
    company_id: s(fd, "company_id"),
    supervisor_id: s(fd, "supervisor_id"),
    area: s(fd, "area"),
    platform: s(fd, "platform"),
    notes: s(fd, "notes"),
  };
}

export async function createGroup(fd: FormData) {
  await requirePerm("operations", "create");
  const supabase = await createClient();
  const { data, error } = await supabase.from("driver_groups").insert(groupRow(fd)).select("id").single();
  if (error) redirect(`/groups?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/groups");
  redirect(`/groups/${data.id}`);
}

export async function updateGroup(fd: FormData) {
  await requirePerm("operations", "edit");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.from("driver_groups").update(groupRow(fd)).eq("id", id);
  if (error) redirect(`/groups/${id}?error=${encodeURIComponent(error.message)}`);
  revalidatePath(`/groups/${id}`);
  redirect(`/groups/${id}?ok=1`);
}

/** Move a driver into (or out of, when group_id is empty) a group. */
export async function setDriverGroup(fd: FormData) {
  const ctx = await requirePerm("hr", "edit");
  const supabase = await createClient();
  const employee_id = String(fd.get("employee_id"));
  const group_id = s(fd, "group_id");
  const back = String(fd.get("back") ?? "/groups");
  const { error } = await supabase.from("employees").update({ group_id }).eq("id", employee_id);
  if (error) redirect(`${back}?error=${encodeURIComponent(error.message)}`);
  await supabase.from("group_history").insert({ employee_id, group_id, moved_by: ctx.profile.id });
  revalidatePath(back);
  redirect(back);
}

export async function deleteGroup(fd: FormData) {
  await requirePerm("operations", "delete");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.from("driver_groups").delete().eq("id", id);
  if (error) redirect(`/groups/${id}?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/groups");
  redirect("/groups");
}
