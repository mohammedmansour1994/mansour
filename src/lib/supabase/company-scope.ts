/** Cookie that holds the company the person chose after signing in. Only a preference: access is checked against their companies. */
export const COMPANY_COOKIE = "company";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isCompanyId = (v: string | null | undefined): v is string => !!v && UUID.test(v);

/** Tables where every row belongs to one company. */
const OWNED = new Set([
  "employees", "driver_groups", "vehicles", "documents", "attachments", "driver_daily", "platform_rates", "cash_handovers",
  "salary_months", "leaves", "traffic_fine_accounts", "traffic_fine_totals", "driver_dues", "payroll_policies", "driver_month_pay", "journal_entries", "fiscal_periods", "budgets", "payment_requests", "vouchers",
  "invoices", "invoice_notes", "bank_reconciliations", "fiscal_years", "fixed_assets", "asset_depreciation", "voucher_allocations", "statement_comments",
]);
/** Tables where a row belongs to one company, or to all of them when company_id is empty. */
const SHARED = new Set(["parties", "cost_centers"]);

const refuse = () =>
  new Response(JSON.stringify({ message: "هذه الصفحة مفتوحة على شركة أخرى. أعد تحميل الصفحة ثم حاول مرة أخرى.", code: "COMPANY_MISMATCH", details: null, hint: null }), {
    status: 409,
    headers: { "content-type": "application/json" },
  });

/**
 * Keeps every database call inside one company, in one place: reads, updates and deletes get a
 * company filter, new rows must belong to the company, and report functions run for it only.
 * Row-level security still decides what the person may do; this only narrows it.
 */
export function companyFetch(companyId: string): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const m = url.pathname.match(/\/rest\/v1\/(rpc\/)?([a-z_]+)$/);
    if (!m) return fetch(input, init);
    const [, rpc, name] = m;
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    let body = init?.body;

    if (rpc) {
      if (typeof body === "string" && body.includes('"p_company"') && name !== "set_company_brand") {
        const args = JSON.parse(body) as { p_company?: string | null };
        if (args.p_company && args.p_company !== companyId) return refuse();
        body = JSON.stringify({ ...args, p_company: companyId });
      }
      return fetch(url, { ...init, body });
    }

    const owned = OWNED.has(name);
    if (!owned && !SHARED.has(name)) return fetch(input, init);

    if (method !== "POST") {
      if (owned) url.searchParams.append("company_id", `eq.${companyId}`);
      else url.searchParams.append("or", `(company_id.is.null,company_id.eq.${companyId})`);
    }
    if ((method === "POST" || method === "PATCH") && typeof body === "string") {
      const parsed = JSON.parse(body) as Record<string, unknown> | Record<string, unknown>[];
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      for (const r of rows) {
        if (r.company_id && r.company_id !== companyId) return refuse();
        if (owned && (method === "POST" || "company_id" in r)) r.company_id = companyId;
      }
      if (method === "POST" && owned && url.searchParams.has("columns") && !url.searchParams.get("columns")!.includes('"company_id"'))
        url.searchParams.set("columns", `${url.searchParams.get("columns")},"company_id"`);
      body = JSON.stringify(parsed);
    }
    return fetch(url, { ...init, body });
  };
}
