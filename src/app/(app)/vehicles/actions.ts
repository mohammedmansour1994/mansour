"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { VEHICLE_SECTIONS, rowFromForm } from "@/lib/fields";
import { isFile, uploadFile, BUCKET } from "@/lib/storage";

const num = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : Number(v);
};

export async function createVehicle(fd: FormData) {
  await requirePerm("fleet", "create");
  const supabase = await createClient();
  const { data, error } = await supabase.from("vehicles").insert(rowFromForm(VEHICLE_SECTIONS, fd)).select("id").single();
  if (error) redirect(`/vehicles/new?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/vehicles");
  redirect(`/vehicles/${data.id}?ok=1`);
}

export async function updateVehicle(fd: FormData) {
  await requirePerm("fleet", "edit");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.from("vehicles").update(rowFromForm(VEHICLE_SECTIONS, fd)).eq("id", id);
  if (error) redirect(`/vehicles/${id}?error=${encodeURIComponent(error.message)}`);
  revalidatePath(`/vehicles/${id}`);
  redirect(`/vehicles/${id}?ok=1`);
}

async function savePhotos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  fd: FormData,
  vehicleId: string,
  companyId: string,
  assignmentId: string | null,
  userId: string,
) {
  const angles = ["front", "back", "left", "right", "interior", "odometer", "damage"];
  for (const a of angles) {
    for (const f of fd.getAll(`photo_${a}`)) {
      if (!isFile(f)) continue;
      const path = await uploadFile(supabase, companyId, `vehicles/${vehicleId}`, f);
      await supabase.from("vehicle_photos").insert({ vehicle_id: vehicleId, assignment_id: assignmentId, angle: a, file_path: path, uploaded_by: userId });
    }
  }
}

/** Hand the vehicle to a driver: closes any open handover, opens a new one, saves photos. */
export async function assignVehicle(fd: FormData) {
  const ctx = await requirePerm("fleet", "edit");
  const supabase = await createClient();
  const vehicleId = String(fd.get("vehicle_id"));
  const employeeId = String(fd.get("employee_id"));
  const odometer = num(fd, "odometer");
  const { data: v } = await supabase.from("vehicles").select("company_id").eq("id", vehicleId).single();
  if (!v) redirect("/vehicles");

  const now = new Date().toISOString();
  await supabase
    .from("vehicle_assignments")
    .update({ returned_at: now, odometer_end: odometer })
    .eq("vehicle_id", vehicleId)
    .is("returned_at", null);
  const { data: a, error } = await supabase
    .from("vehicle_assignments")
    .insert({ vehicle_id: vehicleId, employee_id: employeeId, odometer_start: odometer, notes: String(fd.get("notes") ?? "") || null, created_by: ctx.profile.id })
    .select("id")
    .single();
  if (error) redirect(`/vehicles/${vehicleId}?error=${encodeURIComponent(error.message)}`);
  await supabase.from("vehicles").update({ current_driver_id: employeeId, ...(odometer !== null ? { current_odometer: odometer } : {}) }).eq("id", vehicleId);
  await savePhotos(supabase, fd, vehicleId, v.company_id, a.id, ctx.profile.id);
  revalidatePath(`/vehicles/${vehicleId}`);
  redirect(`/vehicles/${vehicleId}?ok=1`);
}

/** Driver returns the vehicle. */
export async function returnVehicle(fd: FormData) {
  const ctx = await requirePerm("fleet", "edit");
  const supabase = await createClient();
  const vehicleId = String(fd.get("vehicle_id"));
  const odometer = num(fd, "odometer");
  const { data: v } = await supabase.from("vehicles").select("company_id").eq("id", vehicleId).single();
  if (!v) redirect("/vehicles");
  const { data: open } = await supabase
    .from("vehicle_assignments")
    .select("id")
    .eq("vehicle_id", vehicleId)
    .is("returned_at", null)
    .maybeSingle();
  if (open)
    await supabase
      .from("vehicle_assignments")
      .update({ returned_at: new Date().toISOString(), odometer_end: odometer, notes: String(fd.get("notes") ?? "") || null })
      .eq("id", open.id);
  await supabase.from("vehicles").update({ current_driver_id: null, ...(odometer !== null ? { current_odometer: odometer } : {}) }).eq("id", vehicleId);
  await savePhotos(supabase, fd, vehicleId, v.company_id, open?.id ?? null, ctx.profile.id);
  revalidatePath(`/vehicles/${vehicleId}`);
  redirect(`/vehicles/${vehicleId}?ok=1`);
}

export async function addPhotos(fd: FormData) {
  const ctx = await requirePerm("fleet", "edit");
  const supabase = await createClient();
  const vehicleId = String(fd.get("vehicle_id"));
  const { data: v } = await supabase.from("vehicles").select("company_id").eq("id", vehicleId).single();
  if (!v) redirect("/vehicles");
  await savePhotos(supabase, fd, vehicleId, v.company_id, null, ctx.profile.id);
  revalidatePath(`/vehicles/${vehicleId}`);
  redirect(`/vehicles/${vehicleId}?ok=1`);
}

export async function deletePhoto(fd: FormData) {
  await requirePerm("fleet", "delete");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const vehicleId = String(fd.get("vehicle_id"));
  const { data: p } = await supabase.from("vehicle_photos").select("file_path").eq("id", id).single();
  await supabase.from("vehicle_photos").delete().eq("id", id);
  if (p?.file_path) await supabase.storage.from(BUCKET).remove([p.file_path]);
  revalidatePath(`/vehicles/${vehicleId}`);
}

export async function deleteVehicle(fd: FormData) {
  await requirePerm("fleet", "delete");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.from("vehicles").delete().eq("id", id);
  if (error) redirect(`/vehicles/${id}?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/vehicles");
  redirect("/vehicles");
}
