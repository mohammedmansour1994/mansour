"use server";

import { siteUrl } from "@/lib/site-url";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkCaptcha } from "@/lib/captcha";
import { safePath } from "@/lib/safe-path";
import { COMPANY_COOKIE } from "@/lib/supabase/company-scope";

/** Sign in with an email or a username, after the picture check. */
export async function signIn(fd: FormData) {
  // the page that was asked for before signing in
  const back = safePath(String(fd.get("back") ?? "")), keep = back === "/" ? "" : `back=${encodeURIComponent(back)}`;
  if (!checkCaptcha(String(fd.get("captcha") ?? ""), fd.getAll("cap").map(String))) redirect(`/login?captcha=1&${keep}`);
  const supabase = await createClient();
  const login = String(fd.get("login") ?? fd.get("email") ?? "").trim();
  const password = String(fd.get("password") ?? "");
  let email = login;
  if (!login.includes("@")) {
    // a username: the database returns the account email only when the password is right
    const { data } = await supabase.rpc("login_email", { p_login: login, p_password: password });
    if (!data) redirect(`/login?error=1&${keep}`);
    email = String(data);
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(`/login?error=1&${keep}`);
  // every sign-in starts by choosing the company
  (await cookies()).delete(COMPANY_COOKIE);
  redirect(`/select-company?${keep}`);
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

/** "Forgot your email?": shows the masked email behind a username. */
export async function forgotEmail(fd: FormData) {
  const supabase = await createClient();
  const username = String(fd.get("username") ?? "").trim();
  const { data } = username ? await supabase.rpc("login_hint", { p_username: username }) : { data: null };
  redirect(data ? `/login?hint=${encodeURIComponent(String(data))}` : "/login?nohint=1");
}
