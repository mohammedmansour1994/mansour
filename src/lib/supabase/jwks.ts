type Jwks = NonNullable<NonNullable<Parameters<import("@supabase/supabase-js").SupabaseClient["auth"]["getClaims"]>[1]>["jwks"]>;

/**
 * The project's PUBLIC token-signing keys, saved at build time (next.config.ts), so checking who is
 * signed in needs no call to Supabase. Without them every fresh server fetched the keys first, about
 * one second from the region nearest to Kuwait. A token signed with a newer key still works: the
 * library fetches the keys again when it does not find the key here. After revoking a signing key
 * in Supabase, redeploy so the old key is dropped from the build.
 */
function read(): Jwks | undefined {
  try {
    const j = JSON.parse(process.env.SUPABASE_BUILD_JWKS || "null") as Jwks | null;
    return j?.keys?.length ? j : undefined;
  } catch {
    return undefined;
  }
}

export const SIGNING_KEYS = read();
