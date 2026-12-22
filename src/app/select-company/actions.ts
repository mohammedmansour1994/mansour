"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUserCtx } from "@/lib/auth";
import { safePath } from "@/lib/safe-path";
import { COMPANY_COOKIE } from "@/lib/supabase/company-scope";

/** Open one of the person's companies. A session cookie, so the choice is asked again after signing in. */
export async function openCompany(fd: FormData) {
  const ctx = await getUserCtx();
  const company = ctx.allCompanies.find((c) => c.id === String(fd.get("company") ?? ""));
  if (!company) redirect("/select-company");
  (await cookies()).set(COMPANY_COOKIE, company.id, { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  revalidatePath("/", "layout");
  redirect(safePath(String(fd.get("back") ?? "/")));
}
