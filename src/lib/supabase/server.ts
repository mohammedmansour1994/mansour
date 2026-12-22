import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";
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
    SUPABASE_ANON_KEY,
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
 * Admin client (service role). Server-only, bypasses RLS. Pass a company to keep it inside that company.
 * Adding users does not need it: that runs in supabase/functions/create-user.
 */
export const hasAdminKey = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());

export function createAdminClient(companyId?: string) {
  if (!hasAdminKey()) throw new Error("NO_SERVICE_ROLE_KEY");
  return createPlainClient(
    SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
    { auth: { persistSession: false, autoRefreshToken: false }, ...(companyId ? { global: { fetch: companyFetch(companyId) } } : {}) },
  );
}
