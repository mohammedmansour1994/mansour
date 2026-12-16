import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { getT } from "@/lib/i18n";

async function setPassword(fd: FormData) {
  "use server";
  const pw = String(fd.get("password") ?? "");
  if (pw.length < 8 || pw !== String(fd.get("confirm") ?? "")) redirect("/auth/set-password?error=1");
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) redirect("/auth/set-password?error=1");
  redirect("/");
}

export default async function SetPasswordPage({ searchParams }: PageProps<"/auth/set-password">) {
  const t = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return (
    <div className="flex min-h-screen items-center justify-center bg-indigo-900 p-4">
      <form action={setPassword} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-xl">
        <h1 className="text-xl font-bold text-indigo-900">{t("تعيين كلمة المرور")}</h1>
        <p className="text-sm text-slate-500">{data.user.email}</p>
        {sp.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t("8 أحرف على الأقل، ويجب أن تتطابق الكلمتان.")}</p>}
        <input name="password" type="password" minLength={8} required placeholder={t("كلمة المرور الجديدة")} dir="ltr" className={inputCls} />
        <input name="confirm" type="password" minLength={8} required placeholder={t("تأكيد كلمة المرور")} dir="ltr" className={inputCls} />
        <SubmitButton className="w-full rounded-lg bg-indigo-700 py-2.5 text-white hover:bg-indigo-800">{t("حفظ")}</SubmitButton>
      </form>
    </div>
  );
}
