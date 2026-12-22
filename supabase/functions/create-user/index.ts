// Creates a sign-in account (email + password) that works right away: no email is sent.
//
// Runs on Supabase, which hands the function its own admin key, so no key is copied to Vercel.
// The admin key is used only to create the account (and to remove it again if a later step fails).
// Permission checks, role, companies and the employee link all run as the signed-in caller,
// so the same database rules apply as on the users page.

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const ROLES = ["gm", "finance", "ops_manager", "supervisor", "hr", "fleet", "sys_admin"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const fail = (status: number, code: string) => json(status, { error: code });

/** Admin keys, newest kind first. The older service_role key is the fallback. */
function adminKeys(): string[] {
  const keys: string[] = [];
  try {
    const named = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (named.default) keys.push(named.default);
  } catch {
    // not set on this project
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) keys.push(legacy);
  return keys;
}

async function authAdmin(method: string, path: string, body?: unknown): Promise<Response> {
  let res = new Response(null, { status: 500 });
  for (const key of adminKeys()) {
    const headers: Record<string, string> = { apikey: key, "content-type": "application/json" };
    if (!key.startsWith("sb_")) headers.authorization = `Bearer ${key}`;
    res = await fetch(`${URL_BASE}/auth/v1/admin/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status !== 401 && res.status !== 403) break;
  }
  return res;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return fail(405, "method");
  const authorization = req.headers.get("authorization") ?? "";
  const apikey = req.headers.get("apikey") ?? "";
  if (!authorization || !apikey) return fail(401, "signed_out");

  // Database calls made as the signed-in caller (row-level security applies).
  const asCaller = (method: string, path: string, body: unknown) =>
    fetch(`${URL_BASE}/rest/v1/${path}`, {
      method,
      headers: { apikey, authorization, "content-type": "application/json", prefer: "return=representation" },
      body: JSON.stringify(body),
    });
  const rpc = async (name: string, args: unknown) => {
    const r = await asCaller("POST", `rpc/${name}`, args);
    return r.ok ? await r.json() : null;
  };

  const [mayCreate, mayEdit, callerRole] = await Promise.all([
    rpc("can", { p_module: "admin", p_action: "create" }),
    rpc("can", { p_module: "admin", p_action: "edit" }),
    rpc("app_role", {}),
  ]);
  if (mayCreate !== true || mayEdit !== true) return fail(403, "not_allowed");

  const input = await req.json().catch(() => null);
  if (!input || typeof input !== "object") return fail(400, "bad_request");
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  const full_name = String(input.full_name ?? "").trim();
  const role = String(input.role ?? "");
  const companies = [...new Set((Array.isArray(input.companies) ? input.companies : []).map(String))];
  const employeeId = String(input.employee_id ?? "");
  if (!full_name) return fail(400, "name_required");
  if (!EMAIL.test(email)) return fail(400, "bad_email");
  if (password.length < 8) return fail(400, "weak_password");
  if (!ROLES.includes(role) || !companies.every((c) => UUID.test(c as string)) || (employeeId && !UUID.test(employeeId))) return fail(400, "bad_request");
  if (role === "gm" && callerRole !== "gm") return fail(403, "gm_only");

  const created = await authAdmin("POST", "users", { email, password, email_confirm: true, user_metadata: { full_name } });
  const user = await created.json().catch(() => ({}));
  if (!created.ok || !user.id) {
    const code = String(user.error_code ?? user.code ?? "");
    if (code === "email_exists" || code === "user_already_exists") return fail(409, "email_exists");
    if (code === "weak_password") return fail(400, "weak_password");
    if (code === "email_address_invalid" || code === "validation_failed") return fail(400, "bad_email");
    console.error("create failed", created.status, code);
    return fail(502, "create_failed");
  }

  // From here on, a failure removes the new account so that nothing half-made is left behind.
  const undo = async (step: string, status: number) => {
    const removed = await authAdmin("DELETE", `users/${user.id}`).catch(() => null);
    console.error("setup failed", step, status, "account removed:", removed?.ok === true);
    return fail(502, removed?.ok ? "setup_failed" : "setup_failed_account_left");
  };
  try {
    const p = await asCaller("PATCH", `profiles?id=eq.${user.id}`, { full_name, role, is_active: true });
    if (!p.ok || (await p.json()).length !== 1) return await undo("profile", p.status);
    if (companies.length) {
      const c = await asCaller("POST", "user_companies", companies.map((company_id) => ({ user_id: user.id, company_id })));
      if (!c.ok) return await undo("companies", c.status);
    }
  } catch {
    return await undo("network", 0);
  }

  // The account is usable without the employee link, so a refused link is reported, not undone.
  let linked = true;
  if (employeeId) {
    const e = await asCaller("PATCH", `employees?id=eq.${employeeId}&user_id=is.null`, { user_id: user.id }).catch(() => null);
    linked = !!e?.ok && (await e.json()).length === 1;
  }
  return json(200, { id: user.id, linked });
});
