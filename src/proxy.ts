import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";
import { SIGNING_KEYS } from "@/lib/supabase/jwks";

const PUBLIC_PATHS = ["/login", "/auth", "/lang", "/theme", "/api/cron"];

/** A plain bilingual page that says what is wrong with the server settings (never shows a secret). */
function setupProblem(lines: string[]) {
  const items = lines.map((l) => `<li>${l}</li>`).join("");
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Delivery and More</title></head>
<body style="font-family:system-ui,sans-serif;background:#f3f6f5;color:#0d1033;padding:24px;line-height:1.7">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;padding:24px;border:1px solid #dde6e3">
<h2 style="margin-top:0">إعدادات الخادم غير مكتملة</h2>
<ul>${items}</ul>
<p style="color:#5b6b69;font-size:14px">في Vercel: Settings ثم Environment Variables، صحّح القيمة، ثم Deployments ثم Redeploy.</p>
<p style="color:#5b6b69;font-size:13px" dir="ltr">Server settings are incomplete: fix the Environment Variables in Vercel, then Redeploy.</p>
</div></body></html>`;
  return new NextResponse(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function proxy(request: NextRequest) {
  const problems: string[] = [];
  if (!/^https?:\/\/[^\s/]+$/i.test(SUPABASE_URL))
    problems.push("قيمة NEXT_PUBLIC_SUPABASE_URL غير صحيحة. يجب أن تكون بالشكل https://xxxx.supabase.co");
  if (problems.length) return setupProblem(problems);

  const path = request.nextUrl.pathname;
  const here = path + request.nextUrl.search;
  // read by getCtx, so choosing a company or signing in leads back to the page that was asked for
  request.headers.set("x-here", here);
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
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
    // getClaims checks the signed token locally when the project uses signing keys
    // (no round trip to Supabase on every click) and refreshes an expired session.
    const { data, error } = await supabase.auth.getClaims(undefined, { jwks: SIGNING_KEYS });
    user = data?.claims?.sub ? { id: data.claims.sub } : null;
    if (error && /fetch|network|ENOTFOUND|Invalid API key/i.test(error.message))
      return setupProblem([`تعذّر الاتصال بـ Supabase: ${error.message}`, "تأكد أن الرابط والمفتاح من نفس مشروع Supabase (Project Settings ثم API)."]);
  } catch (e) {
    return setupProblem([`تعذّر الاتصال بـ Supabase: ${(e as Error).message}`]);
  }

  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = here === "/" || path.startsWith("/api/") ? "" : `?back=${encodeURIComponent(here)}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
