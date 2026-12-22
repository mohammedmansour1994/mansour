"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requirePerm } from "@/lib/auth";
import { createAdminClient, createClient, hasAdminKey } from "@/lib/supabase/server";
import { runAlerts, siteUrl } from "@/lib/alerts";

const back = (q: string) => redirect(`/settings/alerts?${q}`);

export async function addAlertEmail(fd: FormData) {
  await requirePerm("admin", "edit");
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back(`error=${encodeURIComponent("البريد الإلكتروني غير صحيح")}`);
  const supabase = await createClient();
  const { error } = await supabase.from("alert_emails").upsert({ email }, { onConflict: "email" });
  if (error) back(`error=${encodeURIComponent(error.message)}`);
  revalidatePath("/settings/alerts");
  back("ok=added");
}

export async function removeAlertEmail(fd: FormData) {
  await requirePerm("admin", "edit");
  const supabase = await createClient();
  await supabase.from("alert_emails").delete().eq("id", String(fd.get("id")));
  revalidatePath("/settings/alerts");
  back("ok=removed");
}

/** Send the current list (everything within 30 days) to the signed-in user's own email, to check that email works. */
export async function sendTestAlert() {
  const ctx = await requirePerm("admin", "edit");
  if (!ctx.profile.email) back(`error=${encodeURIComponent("لا يوجد بريد إلكتروني في حسابك")}`);
  if (!hasAdminKey()) back(`error=${encodeURIComponent("مفتاح SUPABASE_SERVICE_ROLE_KEY غير مضاف في Vercel")}`);
  if (!ctx.company) back(`error=${encodeURIComponent("اختر الشركة أولاً")}`);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const r = await runAlerts(createAdminClient(ctx.company!.id), ctx.company!, siteUrl() || origin, { all: true, onlyTo: [ctx.profile.email!] });
  if (r.items === 0) back("ok=empty");
  if (r.error) back(`error=${encodeURIComponent(r.error === "NO_RESEND_KEY" ? "مفتاح RESEND_API_KEY غير مضاف في Vercel" : r.error)}`);
  back(`ok=sent&n=${r.items}`);
}
