"use server";

import { siteUrl } from "@/lib/site-url";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(fd.get("email") ?? "").trim(),
    password: String(fd.get("password") ?? ""),
  });
  if (error) redirect("/login?error=1");
  redirect("/");
}

export async function forgotPassword(fd: FormData) {
  const supabase = await createClient();
  const email = String(fd.get("email") ?? "").trim();
  if (email) {
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${await siteUrl()}/auth/callback?next=/auth/set-password`,
    });
  }
  redirect("/login?sent=1");
}
