import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { COMPANY_COOKIE, companyFetch, isCompanyId } from "./company-scope";

/**
 * Supabase client acting as the signed-in user (row-level security applies), kept inside the
 * company the person chose. `allCompanies` is for the few screens about the companies themselves.
 */
export async function createClient(opts: { allCompanies?: boolean } = {}) {
  const cookieStore = await cookies();
  const company = cookieStore.get(COMPANY_COOKIE)?.value;
  return createServerClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      ...(!opts.allCompanies && isCompanyId(company) ? { global: { fetch: companyFetch(company) } } : {}),
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component: the proxy refreshes the session instead.
          }
        },
      },
    },
  );
}

/**
 * Server-only key that bypasses RLS: the secret key (sb_secret_...), or the older service_role key
 * until Supabase stops accepting it at the end of 2026.
 */
const adminKey = () => process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

export const hasAdminKey = () => Boolean(adminKey());

/**
 * Admin client. Server-only, bypasses RLS. Pass a company to keep it inside that company.
 * Adding users does not need it: that runs in supabase/functions/create-user.
 */
export function createAdminClient(companyId?: string) {
  const key = adminKey();
  if (!key) throw new Error("NO_SERVICE_ROLE_KEY");
  return createPlainClient(
    SUPABASE_URL,
    key,
    { auth: { persistSession: false, autoRefreshToken: false }, ...(companyId ? { global: { fetch: companyFetch(companyId) } } : {}) },
  );
}
