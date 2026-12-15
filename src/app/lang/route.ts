import { NextResponse, type NextRequest } from "next/server";

// /lang?to=en&back=/employees  → sets the language cookie and goes back.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const to = url.searchParams.get("to") === "en" ? "en" : "ar";
  const back = url.searchParams.get("back") ?? "/";
  const safe = back.startsWith("/") && !back.startsWith("//") ? back : "/";
  const res = NextResponse.redirect(new URL(safe, url.origin));
  res.cookies.set("lang", to, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return res;
}
