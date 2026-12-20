"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { isFile } from "@/lib/storage";

const back = (msg: string, ok = false): never =>
  redirect(`/settings/branding?${ok ? "ok" : "error"}=${encodeURIComponent(msg)}`);

async function guard() {
  const ctx = await getCtx();
  if (!(ctx.profile.role === "gm" || ctx.can("admin", "edit") || ctx.has("coa.manage"))) back("لا تملك صلاحية تعديل الشعارات");
  return ctx;
}

async function upload(folder: string, f: FormDataEntryValue | null) {
  if (!isFile(f)) return null;
  // both the type and the extension must be a raster image: SVG can carry scripts, and a renamed HTML file must not pass
  if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type) || !/\.(png|jpe?g|webp|gif)$/i.test(f.name)) back("الشعار يجب أن يكون صورة PNG أو JPG أو WEBP");
  if (f.size > 2 * 1024 * 1024) back("حجم الشعار أكبر من 2 ميغابايت");
  const supabase = await createClient();
  const ext = (f.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("branding").upload(path, f, { contentType: f.type || undefined, upsert: false });
  if (error) back("فشل رفع الشعار: " + error.message);
  return path;
}

const color = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim();
  return /^#[0-9a-f]{6}$/i.test(s) ? s : null;
};

export async function saveCompanyBrand(fd: FormData) {
  await guard();
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const path = await upload(`companies/${id}`, fd.get("logo"));
  const { error } = await supabase.rpc("set_company_brand", {
    p_company: id,
    p_logo_path: path,
    p_color: color(fd.get("brand_color")),
    p_remove: fd.get("remove") === "1",
  });
  if (error) back(error.message);
  revalidatePath("/", "layout");
  back("تم الحفظ", true);
}

export async function savePartner(fd: FormData) {
  await guard();
  const supabase = await createClient();
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim();
  if (!id && !name) back("اكتب اسم الشريك");
  const row: Record<string, unknown> = {
    brand_color: color(fd.get("brand_color")),
    show_on_login: fd.get("show_on_login") === "on",
  };
  if (name) row.name = name;
  const en = String(fd.get("name_en") ?? "").trim();
  if (en) row.name_en = en;
  let pid = id;
  if (!id) {
    const { data, error } = await supabase.from("parties").insert({ ...row, kind: "platform", name }).select("id").single();
    if (error) back(error.message);
    pid = data!.id;
  }
  const path = await upload(`partners/${pid}`, fd.get("logo"));
  if (path) row.logo_path = path;
  if (fd.get("remove") === "1") row.logo_path = null;
  const { error } = await supabase.from("parties").update(row).eq("id", pid);
  if (error) back(error.message);
  revalidatePath("/", "layout");
  back("تم الحفظ", true);
}
