"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseAmount, POLICY_METHOD_LABELS, POLICY_VEHICLE_LABELS, type PolicyMethod, type PolicyVehicle, type Tier } from "@/lib/pay-policy";

const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);
const PAGE = "/payroll/policy";
const NOT_SAVED = "لم يتم الحفظ. السجل غير موجود أو ليست لديك صلاحية.";

function explain(e: { code?: string; message: string }) {
  if (e.code === "23505") return "يوجد سياسة محفوظة بنفس الاسم. اختر اسماً آخر.";
  if (e.code === "23503") return "لا يمكن حذف سياسة يستخدمها سائقون أو رواتب محسوبة. غيّر سياستهم أولاً.";
  return e.message;
}

/** Save a new policy, or change a saved one. Only the fields of the chosen method are kept. */
export async function savePolicy(fd: FormData) {
  const id = text(fd.get("id"), 40);
  const ctx = await requirePerm("hr", id ? "edit" : "create");
  const fail = (m: string): never => redirect(`${PAGE}?${id ? `edit=${encodeURIComponent(id)}&` : ""}error=${encodeURIComponent(m)}`);
  const vehicle = text(fd.get("vehicle_type"), 20) as PolicyVehicle;
  const method = text(fd.get("method"), 20) as PolicyMethod;
  if (!Object.hasOwn(POLICY_VEHICLE_LABELS, vehicle) || !Object.hasOwn(POLICY_METHOD_LABELS, method)) fail("اختر نوع المركبة وطريقة الحساب");

  let bad = false;
  /** An empty field counts as zero; anything that is not a number stops the save. */
  const num = (key: string, max = 10000) => {
    const raw = text(fd.get(key), 20);
    const v = raw ? parseAmount(raw) : 0;
    if (v === null || v > max) bad = true;
    return v ?? 0;
  };
  const on = (m: PolicyMethod, key: string, max?: number) => (method === m ? num(key, max) : 0);
  const tiers: Tier[] = [];
  if (method === "target")
    for (let i = 0; i < 6; i++) {
      if (!text(fd.get(`tier_rate_${i}`), 20) && !text(fd.get(`tier_fixed_${i}`), 20)) continue;
      tiers.push({ from: num(`tier_from_${i}`), fixed: num(`tier_fixed_${i}`), rate: num(`tier_rate_${i}`) });
    }
  if (method === "per_order") {
    const min = { from: num("min_orders"), fixed: 0, rate: num("short_rate") };
    if (min.from && min.rate) tiers.push(min);
  }
  const contract = text(fd.get("contract_type"), 120) || null;
  const row = {
    name: text(fd.get("name"), 120) || `${contract ?? POLICY_METHOD_LABELS[method]} · ${POLICY_VEHICLE_LABELS[vehicle]}`.slice(0, 120),
    contract_type: contract,
    vehicle_type: vehicle,
    method,
    client_order_rate: num("client_order_rate"),
    client_stacked_rate: num("client_stacked_rate"),
    order_rate: on("per_order", "order_rate"),
    stacked_rate: on("per_order", "stacked_rate"),
    tiers: tiers.sort((a, b) => a.from - b.from),
    stacked_weight: method === "target" ? num("stacked_weight", 1) : 0.5,
    company_charge: on("share", "company_charge"),
    vehicle_rent: on("share", "vehicle_rent"),
    per_order_charge: on("share", "per_order_charge"),
    residency_deduction: num("residency_deduction"),
    housing_deduction: num("housing_deduction"),
    notes: text(fd.get("notes"), 500) || null,
  };
  if (bad) fail("راجع الأرقام: اكتب قيماً صحيحة، ووزن طلب الستاك بين 0 و1");
  if (method === "target" && tiers[0]?.from !== 0) fail("أول شريحة في التارجت يجب أن تبدأ من 0 طلب");
  if (method === "per_order" && !row.order_rate) fail("اكتب سعر الطلب العادي");

  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("payroll_policies").update(row).eq("id", id).select("id")
    : await supabase.from("payroll_policies").insert({ ...row, company_id: ctx.companies[0]?.id }).select("id");
  if (error) fail(explain(error));
  if (!data?.length) fail(NOT_SAVED);
  revalidatePath(PAGE);
  redirect(`${PAGE}?tab=saved&ok=1`);
}

export async function deletePolicy(fd: FormData) {
  await requirePerm("hr", "delete");
  const supabase = await createClient();
  const { data, error } = await supabase.from("payroll_policies").delete().eq("id", text(fd.get("id"), 40)).select("id");
  const msg = error ? explain(error) : data?.length ? null : NOT_SAVED;
  revalidatePath(PAGE);
  redirect(`${PAGE}?tab=saved&${msg ? `error=${encodeURIComponent(msg)}` : "ok=deleted"}`);
}

/** The driver's page, after a change to their policy or a month. */
function driver(fd: FormData) {
  const id = text(fd.get("employee_id"), 40);
  const url = `/employees/${encodeURIComponent(id)}`;
  return {
    id,
    fail: (m: string): never => redirect(`${url}?error=${encodeURIComponent(m)}`),
    done: (): never => {
      revalidatePath(url);
      revalidatePath(PAGE);
      redirect(`${url}?ok=1#policy`);
    },
  };
}

/** Choose the policy one driver is paid by, or none. */
export async function setDriverPolicy(fd: FormData) {
  await requirePerm("hr", "edit");
  const d = driver(fd);
  const policy = text(fd.get("pay_policy_id"), 40) || null;
  const supabase = await createClient();
  if (policy) {
    // Must be a policy of the open company: this read is limited to it.
    const { data } = await supabase.from("payroll_policies").select("id").eq("id", policy).maybeSingle();
    if (!data) d.fail("السياسة غير موجودة في هذه الشركة");
  }
  const { data, error } = await supabase.from("employees").update({ pay_policy_id: policy, pay_housing: fd.get("pay_housing") === "on" }).eq("id", d.id).select("id");
  if (error) d.fail(error.message);
  if (!data?.length) d.fail(NOT_SAVED);
  d.done();
}

/** Record a driver's orders for a month; the salary is calculated from them with the driver's current policy. */
export async function saveMonthOrders(fd: FormData) {
  await requirePerm("hr", "create");
  const d = driver(fd);
  const ym = text(fd.get("month"), 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) d.fail("اختر الشهر");
  const orders = parseAmount(text(fd.get("orders"), 10));
  const stackedRaw = text(fd.get("stacked_orders"), 10);
  const stacked = stackedRaw ? parseAmount(stackedRaw) : 0;
  const revenueRaw = text(fd.get("revenue"), 15);
  const revenue = revenueRaw ? parseAmount(revenueRaw) : null;
  if (orders === null || stacked === null || !Number.isInteger(orders) || !Number.isInteger(stacked) || stacked > orders || orders > 5000 || (revenueRaw && revenue === null))
    return d.fail("راجع عدد الطلبات: طلبات الستاك جزء من إجمالي الطلبات");
  const supabase = await createClient();
  const { data: emp } = await supabase.from("employees").select("company_id, pay_policy_id, pay_housing").eq("id", d.id).maybeSingle();
  if (!emp?.pay_policy_id) return d.fail("اختر سياسة الراتب للسائق أولاً");
  const month = `${ym}-01`;
  const row = { policy_id: emp.pay_policy_id, housing: emp.pay_housing, orders, stacked_orders: stacked, revenue };
  const { data: old } = await supabase.from("driver_month_pay").select("id").eq("employee_id", d.id).eq("month", month).maybeSingle();
  if (old) await requirePerm("hr", "edit");
  const { data, error } = old
    ? await supabase.from("driver_month_pay").update(row).eq("id", old.id).select("id")
    : await supabase.from("driver_month_pay").insert({ ...row, employee_id: d.id, company_id: emp.company_id, month }).select("id");
  if (error) d.fail(error.message);
  if (!data?.length) d.fail(NOT_SAVED);
  d.done();
}
