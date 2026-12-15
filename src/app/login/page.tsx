import { signIn, forgotPassword } from "./actions";
import { inputCls } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-teal-900 to-teal-700 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <h1 className="text-center text-2xl font-bold text-teal-900">نظام سمو</h1>
        <p className="mb-6 text-center text-sm text-slate-500">سمو العالمية لتوصيل الطلبات</p>

        {sp.error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">البريد أو كلمة المرور غير صحيحة.</p>}
        {sp.disabled && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">هذا الحساب معطّل. تواصل مع الإدارة.</p>}
        {sp.sent && <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">إن كان البريد مسجلاً، وصلك رابط لتعيين كلمة المرور.</p>}

        <form action={signIn} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm text-slate-600">البريد الإلكتروني</span>
            <input name="email" type="email" required dir="ltr" className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-slate-600">كلمة المرور</span>
            <input name="password" type="password" required dir="ltr" className={inputCls} />
          </label>
          <SubmitButton className="w-full rounded-lg bg-teal-700 py-2.5 text-white hover:bg-teal-800 disabled:opacity-50">
            دخول
          </SubmitButton>
        </form>

        <details className="mt-6 text-sm">
          <summary className="cursor-pointer text-teal-700">نسيت كلمة المرور؟</summary>
          <form action={forgotPassword} className="mt-3 space-y-2">
            <input name="email" type="email" required dir="ltr" placeholder="البريد الإلكتروني" className={inputCls} />
            <SubmitButton className="w-full rounded-lg border border-teal-700 py-2 text-teal-700 hover:bg-teal-50">
              أرسل رابط التعيين
            </SubmitButton>
          </form>
        </details>
      </div>
    </div>
  );
}
