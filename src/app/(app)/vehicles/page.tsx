import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { OWNERSHIP_LABELS, VEHICLE_STATUS_LABELS, VEHICLE_TYPE_LABELS } from "@/lib/labels";
import { Badge, ButtonLink, ExpiryBadge, PageHeader, Table, Td, btnSecondaryCls, inputCls } from "@/components/ui";

export default async function VehiclesPage({ searchParams }: PageProps<"/vehicles">) {
  const ctx = await requirePerm("fleet", "view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.replace(/[,()%*\\.:]/g, " ").trim() : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const supabase = await createClient();
  let query = supabase
    .from("vehicles")
    .select("id, plate_no, vehicle_type, make, model, year, ownership, status, monthly_rent, registration_expiry, insurance_expiry, employees!vehicles_current_driver_id_fkey(id, full_name_ar)")
    .order("plate_no")
    .limit(500);
  if (q) query = query.or(["plate_no", "make", "model", "chassis_no"].map((c) => `${c}.ilike.*${q}*`).join(","));
  if (status) query = query.eq("status", status);
  const { data: rows } = await query;

  return (
    <div>
      <PageHeader
        title="الأسطول"
        subtitle={`${rows?.length ?? 0} مركبة`}
        actions={ctx.can("fleet", "create") && <ButtonLink href="/vehicles/new">+ إضافة سيارة</ButtonLink>}
      />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="بحث: رقم اللوحة، الماركة…" className={`${inputCls} max-w-xs`} />
        <select name="status" defaultValue={status} className={`${inputCls} max-w-[10rem]`}>
          <option value="">كل الحالات</option>
          {Object.entries(VEHICLE_STATUS_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <button className={btnSecondaryCls}>تصفية</button>
      </form>
      <Table head={["اللوحة", "النوع", "الماركة / الموديل", "الملكية", "الإيجار الشهري", "السائق الحالي", "الحالة", "انتهاء الاستمارة", "انتهاء التأمين"]} empty={!rows?.length}>
        {(rows ?? []).map((r) => {
          const drv = r.employees as unknown as { id: string; full_name_ar: string } | null;
          return (
            <tr key={r.id} className="hover:bg-slate-50">
              <Td><Link href={`/vehicles/${r.id}`} className="font-medium text-teal-700 hover:underline">{r.plate_no}</Link></Td>
              <Td>{VEHICLE_TYPE_LABELS[r.vehicle_type]}</Td>
              <Td>{[r.make, r.model, r.year].filter(Boolean).join(" ") || "—"}</Td>
              <Td>{OWNERSHIP_LABELS[r.ownership]}</Td>
              <Td>{r.monthly_rent != null ? `${r.monthly_rent} د.ك` : "—"}</Td>
              <Td>{drv ? <Link href={`/employees/${drv.id}`} className="hover:underline">{drv.full_name_ar}</Link> : <span className="text-slate-400">غير مسلّمة</span>}</Td>
              <Td><Badge tone={r.status === "active" ? "green" : "amber"}>{VEHICLE_STATUS_LABELS[r.status]}</Badge></Td>
              <Td><ExpiryBadge date={r.registration_expiry} /></Td>
              <Td><ExpiryBadge date={r.insurance_expiry} /></Td>
            </tr>
          );
        })}
      </Table>
    </div>
  );
}
