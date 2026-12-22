"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { BUCKET } from "@/lib/storage";
import { parseNum } from "@/lib/num";
import { todayIso } from "@/lib/gl";

const s = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max) || null;
const fail = (path: string, msg: string): never => redirect(`${path}?error=${encodeURIComponent(msg)}`);
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const EXT = /^(jpe?g|png|webp|gif|heic|pdf)$/;

/**
 * A one-time link the browser uploads a scan to, straight to the private files store, so large
 * scans do not pass through the web server (which refuses requests over about 4.5 MB).
 */
export async function scanUploadUrl(fileName: string): Promise<{ url: string; path: string } | { error: string }> {
  const ctx = await requirePerm("finance", "create");
  const ext = (String(fileName).split(".").pop() ?? "").toLowerCase();
  if (!ctx.company) return { error: "اختر الشركة أولاً" };
  if (!EXT.test(ext)) return { error: "ارفع صورة أو ملف PDF فقط" };
  const supabase = await createClient();
  const path = `${ctx.company.id}/finance/invoices/${crypto.randomUUID()}.${ext}`;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
  return error ? { error: "فشل رفع الملف: " + error.message } : { url: data.signedUrl, path };
}

type Scan = { path: string; name: string; type: string; size: number };

/** Files already uploaded by the browser; only paths of this company's invoice folder are accepted. */
function scansOf(fd: FormData, companyId: string): Scan[] {
  return fd.getAll("scan").flatMap((v) => {
    try {
      const f = JSON.parse(String(v)) as Scan;
      const ok = typeof f.path === "string" && f.path.startsWith(`${companyId}/finance/invoices/`) && !f.path.includes("..");
      return ok ? [{ path: f.path, name: String(f.name).slice(0, 200), type: String(f.type).slice(0, 100), size: Number(f.size) || 0 }] : [];
    } catch {
      return [];
    }
  });
}

async function attach(companyId: string, invoiceId: string, scans: Scan[]) {
  if (!scans.length) return null;
  const supabase = await createClient();
  const { error } = await supabase.from("attachments").insert(
    scans.map((f) => ({
      company_id: companyId, entity_type: "invoice", entity_id: invoiceId,
      file_path: f.path, file_name: f.name, mime_type: f.type || null, size_bytes: f.size,
    })),
  );
  return error?.message ?? null;
}

/** Add an invoice with its scans. Returns an error to show in the form, so nothing typed is lost. */
export async function createInvoice(fd: FormData): Promise<{ error: string }> {
  const ctx = await requirePerm("finance", "create");
  const company = ctx.company;
  if (!company) return { error: "اختر الشركة أولاً" };
  const supabase = await createClient();
  const direction = s(fd, "direction") === "sales" ? "sales" : "purchase";
  const period = s(fd, "period");
  const date = s(fd, "invoice_date");
  const due = s(fd, "due_date");
  if (!isDate(period) || !isDate(date)) return { error: "اختر شهر الفاتورة وتاريخها" };

  const names = fd.getAll("line_desc").map((v) => String(v).trim().slice(0, 300));
  const qs = fd.getAll("line_qty").map(parseNum);
  const ps = fd.getAll("line_price").map(parseNum);
  const lines = names.map((d, i) => ({ d, q: qs[i] || 0, p: ps[i] || 0 })).filter((l) => l.d && l.q > 0 && l.p > 0);
  const amount = lines.length ? Math.round(lines.reduce((a, l) => a + Math.round(l.q * l.p * 1000) / 1000, 0) * 1000) / 1000 : parseNum(fd.get("amount"));
  if (amount <= 0) return { error: "اكتب مبلغ الفاتورة" };
  const post = fd.get("post") === "1";
  if (post && !s(fd, "account_id")) return { error: "اختر بند الفاتورة" };
  const payNow = post && fd.get("pay_now") === "1";
  if (payNow && !s(fd, "cash_account_id")) return { error: "اختر الصندوق أو البنك" };

  let party = s(fd, "party_id");
  const newName = s(fd, "new_party", 200);
  if (party === "new") {
    if (!newName) return { error: "اكتب اسم العميل أو المورد" };
    // a name that is already registered is reused, so a second try never makes a duplicate
    const { data: same } = await supabase.from("parties").select("id").eq("name", newName).limit(1);
    if (same?.[0]) party = same[0].id;
    else {
      const { data, error } = await supabase
        .from("parties")
        .insert({ company_id: company.id, name: newName, phone: s(fd, "new_phone", 40), kind: direction === "sales" ? "customer" : "supplier" })
        .select("id")
        .single();
      if (error) return { error: error.message };
      party = data.id;
    }
  }
  if (!party) return { error: "اختر العميل أو المورد" };

  const { data: id, error } = await supabase.rpc("invoice_create", {
    p_company: company.id, p_direction: direction, p_party: party, p_period: period, p_date: date, p_amount: amount,
    p_due: isDate(due) ? due : null, p_reference: s(fd, "reference", 100), p_description: s(fd, "description"),
    p_lines: lines, p_account: post ? s(fd, "account_id") : null, p_post: post,
  });
  if (error) return { error: error.message };
  const attachError = await attach(company.id, id as string, scansOf(fd, company.id));
  let problem = attachError;
  if (payNow) {
    // the invoice is saved by now: if the payment fails, the invoice page says why and offers to pay again
    const { error: pe } = await supabase.rpc("invoice_settle", {
      p_invoice: id, p_date: todayIso(), p_amount: amount, p_method: s(fd, "method") ?? "cash", p_cash_account: s(fd, "cash_account_id"), p_reference: null,
    });
    if (pe) problem = `الفاتورة اتحفظت، لكن الدفع لم يتم: ${pe.message}`;
  }
  revalidatePath("/finance", "layout");
  redirect(`/finance/invoices/${id}?${problem ? `error=${encodeURIComponent(problem)}` : "ok=1"}`);
}

export async function addScans(fd: FormData) {
  const ctx = await requirePerm("finance", "create");
  const id = String(fd.get("id"));
  const path = `/finance/invoices/${id}`;
  const scans = ctx.company ? scansOf(fd, ctx.company.id) : [];
  if (!scans.length) fail(path, "اختر صورة الفاتورة أولاً");
  const error = await attach(ctx.company!.id, id, scans);
  if (error) fail(path, error);
  revalidatePath("/finance/invoices", "layout");
  redirect(`${path}?ok=1`);
}

/** Pay or collect an invoice: issues the payment or receipt voucher and opens it. */
export async function settleInvoice(fd: FormData) {
  await requirePerm("finance", "view");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { data, error } = await supabase.rpc("invoice_settle", {
    p_invoice: id, p_date: s(fd, "voucher_date"), p_amount: parseNum(fd.get("amount")), p_method: s(fd, "method") ?? "cash",
    p_cash_account: s(fd, "cash_account_id"), p_reference: s(fd, "reference", 100),
  });
  if (error) fail(`/finance/invoices/${id}`, error.message);
  revalidatePath("/finance", "layout");
  redirect(`/finance/vouchers/${data}?ok=1`);
}

export async function cancelInvoice(fd: FormData) {
  await requirePerm("finance", "view");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const { error } = await supabase.rpc("invoice_cancel", { p_invoice: id, p_reason: s(fd, "reason") });
  if (error) fail(`/finance/invoices/${id}`, error.message);
  revalidatePath("/finance", "layout");
  redirect(`/finance/invoices/${id}?ok=1`);
}
