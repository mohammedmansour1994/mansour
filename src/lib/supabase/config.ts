// Public Supabase settings. The publishable key is meant to be public: it only allows what
// row-level security allows. Values set in Vercel take precedence.
// The secret key is NEVER stored here: it lives only in Vercel's environment variables.
const DEFAULT_URL = "https://ukogpmmtyegntyioeegk.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_XeAhFc9dyWaabP-_mA7Vog_EWN44qJF";

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_URL).replace(/\/+$/, "");

/**
 * Supabase stops accepting the older "anon" keys (they start with "eyJ") at the end of 2026.
 * One that is still saved in Vercel is skipped for this project, which has a publishable key.
 */
function publicKey() {
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!key || (key.startsWith("eyJ") && SUPABASE_URL === DEFAULT_URL)) return DEFAULT_PUBLISHABLE_KEY;
  return key;
}

export const SUPABASE_PUBLISHABLE_KEY = publicKey();
