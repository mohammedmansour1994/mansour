"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx, requireCap } from "@/lib/auth";
import { isFile, uploadFile } from "@/lib/storage";
import { EMP_TXN, paysDirectly } from "@/lib/spend";
import { parseNum } from "@/lib/num";

const s = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const n = (fd: FormData, k: string) => parseNum(fd.get(k));
const back = (path: string, msg: string, kind: "error" | "ok" = "error"): never =>
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);

type Sb = Awaited<ReturnType<typeof createClient>>;

async function saveFiles(supabase: Sb, companyId: string, entityType: string, entityId: string, files: FormDataEntryValue[]) {
  for (const f of files) {
    if (!isFile(f)) continue;
    if (f.size > 15 * 1024 * 1024) throw new Error(`الملف ${f.name} أكبر من 15 ميغابايت`);
    const path = await uploadFile(supabase, companyId, `${entityType}/${entityId}`, f);
    const { error } = await supabase.from("attachments").insert({
      company_id: companyId,
      entity_type: entityType,
      entity_id: entityId,
      file_path: path,
      file_name: f.name,
      mime_type: f.type || null,
      size_bytes: f.size,
    });
    if (error) throw new Error(error.message);
  }
}

// ---------------- spend requests ----------------
function requestRow(fd: FormData) {
  const payee_type = s(fd, "payee_type") ?? "other";
  return {
    company_id: s(fd, "company_id"),
    request_date: s(fd, "request_date") ?? undefined,
    needed_by: s(fd, "needed_by"),
    priority: s(fd, "priority") ?? "normal",
    payee_type,
    employee_id: payee_type === "employee" ? s(fd, "employee_id") : null,
    party_id: payee_type === "party" ? s(fd, "party_id") : null,
    payee_name: s(fd, "payee_name"),
    account_id: s(fd, "account_id"),
    cost_center_id: s(fd, "cost_center_id"),
    vehicle_id: s(fd, "vehicle_id"),
    amount: n(fd, "amount"),
    description: s(fd, "description"),
  };
}

export async function saveRequest(fd: FormData) {
  await requireCap("pr.create");
  const supabase = await createClient();
  const id = s(fd, "id");
  const row = requestRow(fd);
  const formPath = id ? `/finance/requests/${id}?edit=1` : "/finance/requests/new";
  if (!row.company_id || !row.account_id || !row.description || row.amount <= 0)
    back(formPath, "أكمل الحقول المطلوبة وأدخل مبلغاً أكبر من صفر");
  let rid = id;
  if (id) {
    const { error } = await supabase.from("payment_requests").update(row).eq("id", id);
    if (error) back(formPath, error.message);
  } else {
    const { data, error } = await supabase.from("payment_requests").insert(row).select("id").single();
    if (error) back(formPath, error.message);
    rid = data!.id;
  }
  try {
    await saveFiles(supabase, row.company_id!, "payment_request", rid!, fd.getAll("files"));
  } catch (e) {
    back(`/finance/requests/${rid}`, (e as Error).message);
  }
  if (s(fd, "intent") === "submit") {
    const { error } = await supabase.rpc("pr_submit", { p_req: rid });
    if (error) back(`/finance/requests/${rid}`, error.message);
  }
  revalidatePath("/finance", "layout");
  redirect(`/finance/requests/${rid}?ok=1`);
}

/** submit | review_approve | review_return | review_reject | approve | return | reject | cancel | delete */
export async function requestAction(fd: FormData) {
  await getCtx();
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const action = String(fd.get("action"));
  const comment = s(fd, "comment");
  const path = `/finance/requests/${id}`;
  let error: { message: string } | null = null;
  if (action === "submit") ({ error } = await supabase.rpc("pr_submit", { p_req: id }));
  else if (action === "gm_approve") ({ error } = await supabase.rpc("pr_gm_approve", { p_req: id, p_comment: comment }));
  else if (action.startsWith("review_"))
    ({ error } = await supabase.rpc("pr_review", { p_req: id, p_decision: action.slice(7), p_comment: comment }));
  else if (["approve", "return", "reject"].includes(action))
    ({ error } = await supabase.rpc("pr_approve", { p_req: id, p_decision: action, p_comment: comment }));
  else if (action === "cancel") ({ error } = await supabase.rpc("pr_cancel", { p_req: id, p_comment: comment }));
  else if (action === "delete") {
    ({ error } = await supabase.from("payment_requests").delete().eq("id", id));
    if (!error) {
      revalidatePath("/finance", "layout");
      redirect("/finance/requests");
    }
  }
  if (error) back(path, error.message);
  revalidatePath("/finance", "layout");
  redirect(`${path}?ok=1`);
}

export async function addAttachments(fd: FormData) {
  await getCtx();
  const supabase = await createClient();
  const type = String(fd.get("entity_type"));
  const id = String(fd.get("entity_id"));
  const company = String(fd.get("company_id"));
  const path = String(fd.get("back") ?? "/");
  try {
    await saveFiles(supabase, company, type, id, fd.getAll("files"));
  } catch (e) {
    back(path, (e as Error).message);
  }
  revalidatePath(path.split("?")[0]);
  redirect(path);
}

export async function deleteAttachment(fd: FormData) {
  await getCtx();
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const path = String(fd.get("back") ?? "/");
  const { data } = await supabase.from("attachments").delete().eq("id", id).select("file_path");
  if (data?.[0]?.file_path) await supabase.storage.from("files").remove([data[0].file_path]);
  revalidatePath(path.split("?")[0]);
  redirect(path);
}

// ---------------- vouchers ----------------
export async function issuePaymentVoucher(fd: FormData) {
  await requireCap("voucher.issue");
  const supabase = await createClient();
  const id = String(fd.get("request_id"));
  const { data, error } = await supabase.rpc("pv_issue", {
    p_req: id,
    p_cash_account: s(fd, "cash_account_id"),
    p_method: s(fd, "method") ?? "cash",
    p_date: s(fd, "voucher_date"),
    p_reference: s(fd, "reference"),
  });
  if (error) back(`/finance/requests/${id}`, error.message);
  revalidatePath("/finance", "layout");
  redirect(`/finance/vouchers/${data}?ok=1`);
}

export async function issueReceiptVoucher(fd: FormData) {
  await requireCap("voucher.issue");
  const supabase = await createClient();
  const company = s(fd, "company_id");
  const { data, error } = await supabase.rpc("rv_issue", {
    p_company: company,
    p_date: s(fd, "voucher_date"),
    p_amount: n(fd, "amount"),
    p_method: s(fd, "method") ?? "cash",
    p_cash_account: s(fd, "cash_account_id"),
    p_counter_account: s(fd, "counter_account_id"),
    p_employee: s(fd, "employee_id"),
    p_party: s(fd, "party_id"),
    p_payer: s(fd, "payee_name"),
    p_description: s(fd, "description"),
    p_reference: s(fd, "reference"),
    p_cost_center: s(fd, "cost_center_id"),
  });
  if (error) back("/finance/vouchers/receipt", error.message);
  try {
    await saveFiles(supabase, company!, "voucher", data as string, fd.getAll("files"));
  } catch (e) {
    back(`/finance/vouchers/${data}`, (e as Error).message);
  }
  revalidatePath("/finance", "layout");
  redirect(`/finance/vouchers/${data}?ok=1`);
}

/** Payment voucher without a spend request (the general manager and finance users who issue vouchers; the database checks it). */
export async function issueDirectPayment(fd: FormData) {
  const ctx = await getCtx();
  if (!paysDirectly(ctx)) back("/finance/requests/new", "لا تملك صلاحية إصدار السندات. قدّم طلب صرف");
  const supabase = await createClient();
  const company = s(fd, "company_id");
  const { data, error } = await supabase.rpc("pv_direct", {
    p_company: company,
    p_date: s(fd, "voucher_date"),
    p_amount: n(fd, "amount"),
    p_method: s(fd, "method") ?? "cash",
    p_cash_account: s(fd, "cash_account_id"),
    p_counter_account: s(fd, "counter_account_id"),
    p_employee: s(fd, "employee_id"),
    p_party: s(fd, "party_id"),
    p_payee: s(fd, "payee_name"),
    p_description: s(fd, "description"),
    p_reference: s(fd, "reference"),
    p_cost_center: s(fd, "cost_center_id"),
  });
  if (error) back("/finance/vouchers/payment", error.message);
  try {
    await saveFiles(supabase, company!, "voucher", data as string, fd.getAll("files"));
  } catch (e) {
    back(`/finance/vouchers/${data}`, (e as Error).message);
  }
  revalidatePath("/finance", "layout");
  redirect(`/finance/vouchers/${data}?ok=1`);
}

/** Correct a voucher and its entry together; the database checks it and writes who changed what. */
export async function editVoucher(fd: FormData) {
  await requireCap("voucher.cancel");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.rpc("voucher_edit", {
    p_voucher: id,
    p_date: s(fd, "voucher_date"),
    p_amount: n(fd, "amount"),
    p_method: s(fd, "method") ?? "cash",
    p_cash_account: s(fd, "cash_account_id"),
    p_counter_account: s(fd, "counter_account_id"),
    p_employee: s(fd, "employee_id"),
    p_party: s(fd, "party_id"),
    p_payee: s(fd, "payee_name"),
    p_description: s(fd, "description"),
    p_reference: s(fd, "reference"),
    p_cost_center: s(fd, "cost_center_id"),
    p_reason: s(fd, "reason"),
  });
  if (error) back(`/finance/vouchers/${id}/edit`, error.message);
  revalidatePath("/finance", "layout");
  redirect(`/finance/vouchers/${id}?ok=1`);
}

export async function cancelVoucher(fd: FormData) {
  await requireCap("voucher.cancel");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.rpc("voucher_cancel", { p_voucher: id, p_reason: s(fd, "reason") });
  if (error) back(`/finance/vouchers/${id}`, error.message);
  revalidatePath("/finance", "layout");
  redirect(`/finance/vouchers/${id}?ok=1`);
}

// ---------------- employee sub-ledger transactions ----------------
export async function createEmployeeTxn(fd: FormData) {
  await requireCap("je.create");
  const supabase = await createClient();
  const company_id = s(fd, "company_id");
  const employee_id = s(fd, "employee_id");
  const amount = n(fd, "amount");
  let dr = s(fd, "dr_account");
  let cr = s(fd, "cr_account");
  const kind = s(fd, "txn_type");
  if (kind && EMP_TXN[kind]) {
    const { data: accs } = await supabase.from("gl_accounts").select("id, code").in("code", [EMP_TXN[kind].dr, EMP_TXN[kind].cr]);
    const byCode = new Map((accs ?? []).map((a) => [a.code, a.id]));
    dr = s(fd, "expense_account") && kind === "custody_settle" ? s(fd, "expense_account") : (byCode.get(EMP_TXN[kind].dr) ?? null);
    cr = byCode.get(EMP_TXN[kind].cr) ?? null;
  }
  const description = s(fd, "description");
  const date = s(fd, "entry_date");
  if (!company_id || !employee_id || !dr || !cr || !description || !date || amount <= 0)
    back("/finance/employee-txn", "أكمل الحقول المطلوبة وأدخل مبلغاً أكبر من صفر");
  const { data: e, error } = await supabase
    .from("journal_entries")
    .insert({ company_id, entry_date: date, description, reference: s(fd, "reference"), source: "employee" })
    .select("id")
    .single();
  if (error) back("/finance/employee-txn", error.message);
  const { error: le } = await supabase.from("journal_lines").insert([
    { entry_id: e!.id, line_no: 1, account_id: dr, debit: amount, credit: 0, description, employee_id, vehicle_id: s(fd, "vehicle_id") },
    { entry_id: e!.id, line_no: 2, account_id: cr, debit: 0, credit: amount, description, employee_id },
  ]);
  if (le) {
    await supabase.from("journal_entries").delete().eq("id", e!.id);
    back("/finance/employee-txn", le.message);
  }
  try {
    await saveFiles(supabase, company_id!, "journal_entry", e!.id, fd.getAll("files"));
  } catch (err) {
    back(`/finance/journal/${e!.id}`, (err as Error).message);
  }
  const { error: se } = await supabase.rpc("je_submit", { p_entry: e!.id });
  if (se) back(`/finance/journal/${e!.id}`, se.message);
  revalidatePath("/finance", "layout");
  redirect(`/finance/journal/${e!.id}?ok=1`);
}

// ---------------- parties ----------------
export async function saveParty(fd: FormData) {
  await requireCap("coa.manage");
  const supabase = await createClient();
  const from = s(fd, "back");
  const id = s(fd, "id");
  const page = id && from === "party" ? `/finance/parties/${id}` : from === "customers" || from === "suppliers" ? `/finance/${from}` : "/finance/parties";
  // only the fields the form has are written, so a short form never empties the rest of the file
  const text = ["company_id", "name", "name_en", "phone", "email", "address", "contact_name", "civil_id", "tax_number", "cr_number", "iban", "notes"];
  const row: Record<string, string | number | boolean | null> = { kind: s(fd, "kind") ?? "supplier" };
  for (const k of text) if (fd.has(k)) row[k] = s(fd, k);
  for (const k of ["credit_limit", "payment_days"]) if (fd.has(k)) row[k] = s(fd, k) == null ? null : k === "payment_days" ? Math.round(n(fd, k)) : n(fd, k);
  if (id) row.is_active = fd.get("is_active") === "1";
  if (!row.name) back(page, "اكتب اسم الجهة");
  const { data, error } = id
    ? await supabase.from("parties").update(row).eq("id", id).select("id")
    : await supabase.from("parties").insert(row).select("id");
  if (error || !data?.length) back(page, error ? (error.code === "23514" ? "راجع حد الائتمان ومدة السداد (من 0 إلى 365 يوم)" : error.message) : "لم يتم الحفظ");
  revalidatePath("/finance", "layout");
  back(page, "تم الحفظ", "ok");
}

/** The agreed items and prices of a customer or a supplier; new invoices are filled in from them. */
export async function saveContract(fd: FormData) {
  await requireCap("coa.manage");
  const supabase = await createClient();
  const id = s(fd, "id");
  const page = `/finance/parties/${id}`;
  const qty = fd.getAll("line_qty"), price = fd.getAll("line_price");
  const items: { d: string; q: number | null; p: number }[] = [];
  for (const [i, v] of fd.getAll("line_desc").entries()) {
    const d = String(v).trim().slice(0, 300), p = parseNum(price[i]), typed = String(qty[i] ?? "").trim(), q = typed ? parseNum(typed) : null;
    if (!d && !String(price[i] ?? "").trim()) continue;
    if (!d || !(p > 0) || (q != null && !(q > 0))) back(page, "اكتب اسم كل بند وسعره أكبر من صفر");
    items.push({ d, q, p });
  }
  const { data, error } = await supabase.from("parties").update({ contract_items: items }).eq("id", id).select("id");
  if (error || !data?.length) back(page, error?.message ?? "لم يتم الحفظ");
  revalidatePath("/finance", "layout");
  back(page, "تم الحفظ", "ok");
}

// ---------------- notifications ----------------
export async function markNotifications(fd: FormData) {
  const ctx = await getCtx();
  const supabase = await createClient();
  const id = s(fd, "id");
  let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", ctx.profile.id).is("read_at", null);
  if (id) q = q.eq("id", Number(id));
  await q;
  const go = s(fd, "go");
  revalidatePath("/", "layout");
  redirect(go && go.startsWith("/") ? go : "/notifications");
}
