"use server";

import { parseNum } from "@/lib/num";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCtx, requirePerm } from "@/lib/auth";
import { isFile, uploadFile } from "@/lib/storage";
import { getCards } from "@/lib/cards";
import { SYSTEM_ACCOUNTS, accountTotals, loadGl, naturalBalance } from "@/lib/gl";

const s = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const n = (fd: FormData, k: string) => parseNum(fd.get(k));
const back = (path: string, msg: string, kind: "error" | "ok" = "error"): never =>
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`);

type Line = {
  account_id: string;
  debit: number;
  credit: number;
  description?: string | null;
  cost_center_id?: string | null;
  employee_id?: string | null;
  vehicle_id?: string | null;
  group_id?: string | null;
  platform?: string | null;
  card_id?: string | null;
};

async function createEntry(
  header: { company_id: string; entry_date: string; description: string; reference?: string | null; source: string },
  lines: Line[],
  file: FormDataEntryValue | null,
  submit: boolean,
) {
  const supabase = await createClient();
  let attachment_path: string | null = null;
  let attachment_name: string | null = null;
  if (isFile(file)) {
    attachment_path = await uploadFile(supabase, header.company_id, "finance", file);
    attachment_name = file.name;
  }
  const { data: e, error } = await supabase
    .from("journal_entries")
    .insert({ ...header, attachment_path, attachment_name })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const { error: le } = await supabase
    .from("journal_lines")
    .insert(lines.map((l, i) => ({ ...l, entry_id: e.id, line_no: i + 1 })));
  if (le) {
    await supabase.from("journal_entries").delete().eq("id", e.id);
    throw new Error(le.message);
  }
  if (submit) {
    const { error: se } = await supabase.rpc("je_submit", { p_entry: e.id });
    if (se) throw new Error(se.message);
  }
  return e.id as string;
}

/** Quick expense / revenue form → balanced journal entry, posted at once. */
export async function createQuickEntry(fd: FormData) {
  await requirePerm("finance", "create");
  const kind = s(fd, "kind") === "revenue" ? "revenue" : "expense";
  const amount = n(fd, "amount");
  const main = s(fd, "account_id");
  const counter = s(fd, "counter_account_id");
  const company_id = s(fd, "company_id");
  const date = s(fd, "entry_date");
  const description = s(fd, "description");
  if (!main || !counter || !company_id || !date || !description || amount <= 0)
    back("/finance/expense", "أكمل الحقول المطلوبة وأدخل مبلغاً أكبر من صفر");
  const dims = {
    cost_center_id: s(fd, "cost_center_id"),
    employee_id: s(fd, "employee_id"),
    vehicle_id: s(fd, "vehicle_id"),
    group_id: s(fd, "group_id"),
    platform: s(fd, "platform"),
  };
  const card = kind === "expense" ? (await getCards()).find((c) => c.id === counter && c.is_active) : undefined;
  const lines: Line[] =
    kind === "expense"
      ? [
          { account_id: main!, debit: amount, credit: 0, description, ...dims },
          { account_id: card?.account_id ?? counter!, debit: 0, credit: amount, description, ...(card ? { employee_id: card.employee_id, card_id: card.id } : { employee_id: dims.employee_id }) },
        ]
      : [
          { account_id: counter!, debit: amount, credit: 0, description, platform: dims.platform },
          { account_id: main!, debit: 0, credit: amount, description, ...dims },
        ];
  let id = "";
  try {
    id = await createEntry(
      { company_id: company_id!, entry_date: date!, description: description!, reference: s(fd, "reference"), source: kind },
      lines,
      fd.get("file"),
      true,
    );
  } catch (e) {
    back("/finance/expense", (e as Error).message);
  }
  revalidatePath("/finance", "layout");
  redirect(`/finance/journal/${id}?ok=1`);
}

/** submit | approve | reject | post | reverse | delete */
export async function entryAction(fd: FormData) {
  const ctx = await getCtx();
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const action = String(fd.get("action"));
  const path = `/finance/journal/${id}`;
  let res: { error: { message: string } | null; data?: unknown } = { error: null };
  if (action === "submit") res = await supabase.rpc("je_submit", { p_entry: id });
  else if (action === "approve") res = await supabase.rpc("je_approve", { p_entry: id, p_comment: s(fd, "comment") });
  else if (action === "reject") res = await supabase.rpc("je_reject", { p_entry: id, p_reason: s(fd, "comment") ?? "—" });
  else if (action === "post") res = await supabase.rpc("je_post", { p_entry: id });
  else if (action === "reverse")
    res = await supabase.rpc("je_reverse", { p_entry: id, p_date: s(fd, "date") ?? undefined, p_reason: s(fd, "comment") });
  else if (action === "approve_post") {
    res = await supabase.rpc("je_approve", { p_entry: id, p_comment: s(fd, "comment") });
    // the general manager's approval covers every level
    for (let k = 0; k < 5 && !res.error && res.data === "partially_approved" && ctx.profile.role === "gm"; k++) res = await supabase.rpc("je_approve", { p_entry: id, p_comment: null });
    if (!res.error && res.data === "approved") res = await supabase.rpc("je_post", { p_entry: id });
  } else if (action === "delete") {
    res = await supabase.from("journal_entries").delete().eq("id", id);
    if (!res.error) {
      revalidatePath("/finance", "layout");
      redirect("/finance/journal");
    }
  }
  if (res.error) back(path, res.error.message);
  revalidatePath("/finance", "layout");
  if (action === "reverse" && typeof res.data === "string") redirect(`/finance/journal/${res.data}?ok=1`);
  redirect(`${path}?ok=1`);
}

export async function addAccount(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const parent = s(fd, "parent_id");
  const { data: p } = parent ? await supabase.from("gl_accounts").select("type").eq("id", parent).single() : { data: null };
  const { error } = await supabase.from("gl_accounts").insert({
    code: s(fd, "code"),
    name_ar: s(fd, "name_ar"),
    name_en: s(fd, "name_en"),
    parent_id: parent,
    type: p?.type ?? s(fd, "type"),
    is_postable: fd.get("is_postable") === "on",
  });
  if (error) back("/finance/accounts", error.message);
  revalidatePath("/finance/accounts");
  back("/finance/accounts", "تمت إضافة الحساب", "ok");
}

/** Add an expense, a revenue item, or a bank / cash box from its name alone: the number is chosen for the person. */
export async function addSimpleAccount(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const kind = s(fd, "kind") ?? "expense";
  const name = s(fd, "name_ar");
  if (!name) back("/finance/accounts", "اكتب الاسم");
  const gl = await loadGl(supabase);
  if (gl.all.some((a) => a.name_ar.trim() === name && a.is_active)) back("/finance/accounts", "الاسم ده موجود بالفعل في دليل الحسابات");
  const bank = kind === "bank";
  const type = bank ? "asset" : kind === "revenue" ? "revenue" : "expense";
  const chosen = gl.byId.get(s(fd, "group_id") ?? "");
  const group = !bank && chosen && !chosen.is_postable && chosen.type === type && chosen.code.length === 4 ? chosen : null;
  const parent = group ?? gl.byCode.get(bank ? "11" : type === "revenue" ? "4" : "5");
  if (!parent) return back("/finance/accounts", "دليل الحسابات غير مكتمل");
  const [first, last] = group ? [Number(group.code) + 1, Number(group.code) + 99] : bank ? [1121, 1129] : type === "revenue" ? [4501, 4799] : [5601, 5899];
  let code = first;
  while (code <= last && gl.byCode.has(String(code))) code++;
  if (code > last) back("/finance/accounts", "لا يوجد رقم متاح في هذه المجموعة. استخدم الإضافة المتقدمة");
  const { error } = await supabase.from("gl_accounts").insert({
    code: String(code), name_ar: name, name_en: s(fd, "name_en"), parent_id: parent.id, type, is_postable: true, is_cash: bank, sort: code,
  });
  if (error) back("/finance/accounts", error.message);
  revalidatePath("/finance", "layout");
  back("/finance/accounts", `تمت إضافة «${name}»`, "ok");
}

/** Add a payment card. Only its last four digits are kept, even if the whole number is typed. */
export async function addCard(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const name = s(fd, "name");
  const last4 = (s(fd, "last4") ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(-4);
  if (!name || last4.length !== 4) back("/finance/accounts", "اكتب اسم البطاقة وآخر 4 أرقام منها");
  const { data: custody } = await supabase.from("gl_accounts").select("id").eq("code", "1146").maybeSingle();
  if (!custody) return back("/finance/accounts", "دليل الحسابات غير مكتمل");
  const { error } = await supabase.from("payment_cards").insert({
    name, last4, bank: s(fd, "bank") ?? "", employee_id: s(fd, "employee_id"), account_id: custody.id, funded_from: s(fd, "funded_from"),
  });
  if (error) back("/finance/accounts", error.code === "23505" ? "البطاقة دي موجودة بالفعل" : error.message);
  revalidatePath("/finance", "layout");
  back("/finance/accounts", `تمت إضافة «${name}»`, "ok");
}

export async function toggleCard(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const { data, error } = await supabase.from("payment_cards").update({ is_active: fd.get("active") === "1" }).eq("id", String(fd.get("id"))).select("id");
  if (error || !data?.length) back("/finance/accounts", error?.message ?? "لم يتم التعديل");
  revalidatePath("/finance", "layout");
  back("/finance/accounts", "تم الحفظ", "ok");
}

export async function renameAccount(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const name = s(fd, "name_ar");
  if (!name) back("/finance/accounts", "اكتب الاسم");
  const { data, error } = await supabase
    .from("gl_accounts")
    .update({ name_ar: name, name_en: s(fd, "name_en"), ...(fd.has("cash_shown") ? { is_cash: fd.get("is_cash") === "1" } : {}) })
    .eq("id", String(fd.get("id")))
    .select("id");
  if (error || !data?.length) back("/finance/accounts", error?.message ?? "لم يتم التعديل");
  revalidatePath("/finance", "layout");
  back("/finance/accounts", "تم تعديل الاسم", "ok");
}

/** Delete an account that was never used. The database refuses when entries, vouchers or sub-accounts point to it. */
export async function deleteAccount(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient({ allCompanies: true });
  const id = String(fd.get("id"));
  const [{ data: a }, { count, error: be }] = await Promise.all([
    supabase.from("gl_accounts").select("code").eq("id", id).maybeSingle(),
    supabase.from("budgets").select("account_id", { count: "exact", head: true }).eq("account_id", id).neq("amount", 0),
  ]);
  if (!a || SYSTEM_ACCOUNTS.has(a.code)) back("/finance/accounts", "حساب أساسي يستخدمه السيستم. يمكنك تعديل اسمه فقط");
  if (be || count) back("/finance/accounts", "الحساب عليه موازنة. أوقفه بدلاً من حذفه");
  const { data, error } = await supabase.from("gl_accounts").delete().eq("id", id).select("id");
  if (error || !data?.length)
    back("/finance/accounts", !error || error.code === "23503" ? "الحساب مستخدم في قيود أو تحته حسابات. أوقفه بدلاً من حذفه" : error.message);
  revalidatePath("/finance", "layout");
  back("/finance/accounts", "تم الحذف", "ok");
}

export async function toggleAccount(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const { data: a } = await supabase.from("gl_accounts").select("code").eq("id", String(fd.get("id"))).maybeSingle();
  if (!a || SYSTEM_ACCOUNTS.has(a.code)) back("/finance/accounts", "حساب أساسي يستخدمه السيستم. يمكنك تعديل اسمه فقط");
  await supabase.from("gl_accounts").update({ is_active: fd.get("active") === "1" }).eq("id", String(fd.get("id")));
  revalidatePath("/finance/accounts");
}

export async function saveBudget(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const company_id = String(fd.get("company_id"));
  const year = Number(fd.get("year"));
  const month = Number(fd.get("month"));
  const rows: { company_id: string; account_id: string; year: number; month: number; amount: number }[] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("b_")) continue;
    rows.push({ company_id, account_id: k.slice(2), year, month, amount: Number(String(v).replace(/,/g, "")) || 0 });
  }
  const { error } = await supabase.from("budgets").upsert(rows);
  const path = `/finance/budget?company=${company_id}&month=${year}-${String(month).padStart(2, "0")}`;
  if (error) back(path, error.message);
  revalidatePath("/finance", "layout");
  back(path, "تم حفظ الموازنة", "ok");
}

export async function copyBudget(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const company_id = String(fd.get("company_id"));
  const year = Number(fd.get("year"));
  const month = Number(fd.get("month"));
  const prev = new Date(year, month - 2, 1);
  const { data } = await supabase
    .from("budgets")
    .select("account_id, amount")
    .eq("company_id", company_id)
    .eq("year", prev.getFullYear())
    .eq("month", prev.getMonth() + 1);
  if (data?.length)
    await supabase.from("budgets").upsert(data.map((r) => ({ ...r, company_id, year, month })));
  revalidatePath("/finance/budget");
  back(`/finance/budget?company=${company_id}&month=${year}-${String(month).padStart(2, "0")}`, "تم نسخ موازنة الشهر السابق", "ok");
}

export async function setPeriod(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const company = String(fd.get("company_id"));
  const year = Number(fd.get("year"));
  const { error } = await supabase.rpc("period_set_status", {
    p_company: company,
    p_year: year,
    p_month: Number(fd.get("month")),
    p_status: String(fd.get("status")),
  });
  const path = `/finance/periods?company=${company}&year=${year}`;
  if (error) back(path, error.message);
  revalidatePath("/finance/periods");
  redirect(path);
}

/** Fill the coming months of a year with a forecast budget: the average actual of the last 3 closed months, only where no budget was entered. */
export async function forecastBudget(fd: FormData) {
  await requirePerm("finance", "edit");
  const supabase = await createClient();
  const company_id = String(fd.get("company_id"));
  const year = Number(fd.get("year"));
  const now = new Date();
  const firstMonth = year === now.getFullYear() ? now.getMonth() + 1 : year > now.getFullYear() ? 1 : 13;
  const path = `/finance/budget/analysis?company=${company_id}&year=${year}`;
  if (firstMonth > 12) back(path, "لا توجد أشهر قادمة في هذه السنة");

  const gl = await loadGl(supabase);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const totals = await Promise.all(
    [1, 2, 3].map((k) => {
      const s = new Date(Date.UTC(now.getFullYear(), now.getMonth() - k, 1));
      const e = new Date(Date.UTC(now.getFullYear(), now.getMonth() - k + 1, 0));
      return accountTotals(supabase, company_id, iso(s), iso(e));
    }),
  );
  const { data: have } = await supabase.from("budgets").select("account_id, month").eq("company_id", company_id).eq("year", year);
  const taken = new Set((have ?? []).map((b) => `${b.account_id}|${b.month}`));
  const rows: { company_id: string; account_id: string; year: number; month: number; amount: number }[] = [];
  for (const a of gl.postable) {
    if (a.type !== "expense" && a.type !== "revenue") continue;
    const avg =
      totals.reduce((s, tot) => {
        const x = tot.get(a.id);
        return s + (x ? naturalBalance(a.type, x.debit, x.credit) : 0);
      }, 0) / 3;
    const amount = Math.round(avg * 1000) / 1000;
    if (amount <= 0) continue;
    for (let m = firstMonth; m <= 12; m++)
      if (!taken.has(`${a.id}|${m}`)) rows.push({ company_id, account_id: a.id, year, month: m, amount });
  }
  if (rows.length) {
    const { error } = await supabase.from("budgets").upsert(rows);
    if (error) back(path, error.message);
  }
  revalidatePath("/finance/budget");
  back(path, rows.length ? "تم توليد الموازنة المتوقعة" : "لا توجد بنود تحتاج موازنة", "ok");
}

/** Correct an entry in place; the database checks it and writes who changed what. */
export async function editEntry(fd: FormData) {
  await requirePerm("finance", "create");
  const supabase = await createClient();
  const id = String(fd.get("id"));
  const path = `/finance/journal/${id}/edit`;
  type Row = { id?: string; account: string; side: "d" | "c"; amount: number; employee: string; party: string; cc: string; text: string };
  let rows: Row[] = [];
  try {
    rows = JSON.parse(String(fd.get("lines")));
  } catch {
    back(path, "لم يتم الحفظ");
  }
  const cards = await getCards();
  const { error } = await supabase.rpc("je_edit", {
    p_entry: id,
    p_date: s(fd, "entry_date"),
    p_description: s(fd, "description"),
    p_reference: s(fd, "reference"),
    p_reason: s(fd, "reason"),
    p_lines: rows.map((r) => {
      const card = cards.find((c) => c.id === r.account);
      return {
        id: r.id ?? null, a: (card ? card.account_id : r.account) || null, k: card?.id ?? null, d: r.side === "d" ? r.amount : 0, c: r.side === "c" ? r.amount : 0,
        t: r.text, e: (card ? card.employee_id : r.employee) || null, p: r.party || null, cc: r.cc || null,
      };
    }),
  });
  if (error) back(path, error.message);
  revalidatePath("/finance", "layout");
  redirect(`/finance/journal/${id}?ok=1`);
}
