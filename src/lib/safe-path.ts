/**
 * A same-site path to redirect to after sign-in, language or theme changes.
 * Rejects "//evil.com" and "/\evil.com" (browsers read both as another site) and anything
 * that does not stay on our own origin.
 */
export function safePath(next: string | null | undefined, fallback = "/") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  try {
    const u = new URL(next, "http://local.invalid");
    return u.origin === "http://local.invalid" ? u.pathname + u.search + u.hash : fallback;
  } catch {
    return fallback;
  }
}
