import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/auth", "/lang", "/theme"];

/** A plain bilingual page that says what is wrong with the server settings (never shows a secret). */
function setupProblem(lines: string[]) {
  const items = lines.map((l) => `<li>${l}</li>`).join("");
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sumou</title></head>
<body style="font-family:system-ui,sans-serif;background:#f3f6f5;color:#0a2b2a;padding:24px;line-height:1.7">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;padding:24px;border:1px solid #dde6e3">
<h2 style="margin-top:0">إعدادات الخادم غير مكتملة</h2>
<ul>${items}</ul>
<p style="color:#5b6b69;font-size:14px">في Vercel: Settings ثم Environment Variables، صحّح القيمة، ثم Deployments ثم Redeploy.</p>
<p style="color:#5b6b69;font-size:13px" dir="ltr">Server settings are incomplete: fix the Environment Variables in Vercel, then Redeploy.</p>
</div></body></html>`;
  return new NextResponse(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const problems: string[] = [];
  if (!url) problems.push("المتغير NEXT_PUBLIC_SUPABASE_URL غير موجود.");
  else if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url.trim()) && !/^http:\/\/localhost/.test(url))
    problems.push("قيمة NEXT_PUBLIC_SUPABASE_URL غير صحيحة. يجب أن تكون بالشكل https://xxxx.supabase.co بدون مسافات أو شرطة في آخرها أو /rest/v1.");
  if (!key) problems.push("المتغير NEXT_PUBLIC_SUPABASE_ANON_KEY غير موجود.");
  else if (key.trim() !== key) problems.push("قيمة NEXT_PUBLIC_SUPABASE_ANON_KEY فيها مسافة أو سطر زائد في البداية أو النهاية.");
  if (problems.length) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) problems.push("المتغير SUPABASE_SERVICE_ROLE_KEY غير موجود (مطلوب لدعوة المستخدمين).");
    return setupProblem(problems);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  let user: { id: string } | null = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    user = data.user;
    if (error && /fetch|network|ENOTFOUND|Invalid API key/i.test(error.message))
      return setupProblem([`تعذّر الاتصال بـ Supabase: ${error.message}`, "تأكد أن الرابط والمفتاح من نفس مشروع Supabase (Project Settings ثم API)."]);
  } catch (e) {
    return setupProblem([`تعذّر الاتصال بـ Supabase: ${(e as Error).message}`]);
  }

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
