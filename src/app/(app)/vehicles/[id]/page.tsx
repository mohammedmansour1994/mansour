import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { VEHICLE_SECTIONS } from "@/lib/fields";
import { PHOTO_ANGLE_LABELS, VEHICLE_STATUS_LABELS } from "@/lib/labels";
import { signedUrls } from "@/lib/storage";
import { EntityForm } from "@/components/EntityForm";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { SubmitButton } from "@/components/SubmitButton";
import { Badge, Card, ExpiryBadge, Flash, PageHeader, Table, Td, btnDangerCls, inputCls } from "@/components/ui";
import { addPhotos, assignVehicle, deletePhoto, deleteVehicle, returnVehicle, updateVehicle } from "../actions";
import { getT } from "@/lib/i18n";

const HANDOVER_ANGLES = ["front", "back", "left", "right", "interior", "odometer", "damage"];

async function PhotoInputs() {
  const t = await getT();
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {HANDOVER_ANGLES.map((a) => (
        <label key={a} className="block text-sm">
          <span className="mb-1 block text-slate-600">{t("صورة:")} {t(PHOTO_ANGLE_LABELS[a])}</span>
          <input type="file" name={`photo_${a}`} accept="image/*" capture="environment" multiple={a === "damage"} className="w-full text-xs" />
        </label>
      ))}
    </div>
  );
}

export default async function VehiclePage({ params, searchParams }: PageProps<"/vehicles/[id]">) {
  const t = await getT();
  const ctx = await requirePerm("fleet", "view");
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();

  const { data: v } = await supabase
    .from("vehicles")
    .select("*, employees!vehicles_current_driver_id_fkey(id, full_name_ar, phone)")
    .eq("id", id)
    .maybeSingle();
  if (!v) return <RecordElsewhere table="vehicles" id={id} back={`/vehicles/${id}`} />;

  const [{ data: photos }, { data: history }, { data: drivers }, opts] = await Promise.all([
    supabase.from("vehicle_photos").select("*").eq("vehicle_id", id).order("taken_at", { ascending: false }).limit(60),
    supabase
      .from("vehicle_assignments")
      .select("id, assigned_at, returned_at, odometer_start, odometer_end, notes, employees(id, full_name_ar)")
      .eq("vehicle_id", id)
      .order("assigned_at", { ascending: false }),
    supabase.from("employees").select("id, full_name_ar").eq("job_type", "driver").eq("status", "active").order("full_name_ar"),
    formOptions(),
  ]);
  const urls = await signedUrls(supabase, (photos ?? []).map((p) => p.file_path));
  const driver = v.employees as { id: string; full_name_ar: string; phone: string | null } | null;
  const canEdit = ctx.can("fleet", "edit");
  const fmt = (d: string | null) => (d ? new Date(d).toLocaleString("ar-KW-u-nu-latn", { dateStyle: "medium", timeStyle: "short" }) : "—");

  return (
    <div>
      <PageHeader module="fleet" icon="vehicles"
        title={`${v.plate_no}`}
        subtitle={[v.make, v.model, v.year, v.color].filter(Boolean).join(" · ")}
        actions={<Badge tone={v.status === "active" ? "green" : "amber"}>{t(VEHICLE_STATUS_LABELS[v.status])}</Badge>}
      />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t("السائق الحالي")}>
          {driver ? (
            <div className="space-y-1 text-sm">
              <Link href={`/employees/${driver.id}`} className="text-lg font-medium text-indigo-700 hover:underline">{driver.full_name_ar}</Link>
              <div dir="ltr" className="text-end">{driver.phone ?? ""}</div>
              <div className="text-slate-500">{t("قراءة العداد الحالية:")} {v.current_odometer ?? "—"} {t("كم")}</div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">{t("السيارة غير مسلّمة لأي سائق.")}</p>
          )}
        </Card>
        <Card title={t("تواريخ مهمة")}>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">{t("انتهاء الاستمارة")}</dt><dd><ExpiryBadge date={v.registration_expiry} /></dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("انتهاء التأمين")}</dt><dd><ExpiryBadge date={v.insurance_expiry} /></dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("نهاية عقد الإيجار")}</dt><dd><ExpiryBadge date={v.rent_end} /></dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">{t("الإيجار الشهري")}</dt><dd>{v.monthly_rent != null ? `${v.monthly_rent} ${t("د.ك")}` : "—"}</dd></div>
          </dl>
        </Card>
      </div>

      {canEdit && (
        <Card title={driver ? t("استلام السيارة من السائق أو تسليمها لسائق آخر") : t("تسليم السيارة لسائق")}>
          <div className="space-y-6">
            <form action={assignVehicle} className="space-y-3">
              <input type="hidden" name="vehicle_id" value={id} />
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <label className="block text-sm">
                  <span className="mb-1 block text-slate-600">{t("السائق المستلم *")}</span>
                  <select name="employee_id" required className={inputCls}>
                    {(drivers ?? []).filter((d) => d.id !== driver?.id).map((d) => (
                      <option key={d.id} value={d.id}>{d.full_name_ar}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-slate-600">{t("قراءة العداد (كم)")}</span>
                  <input name="odometer" type="number" className={inputCls} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block text-slate-600">{t("ملاحظات")}</span>
                  <input name="notes" className={inputCls} />
                </label>
              </div>
              <PhotoInputs />
              <SubmitButton>{driver ? t("تسليم لسائق آخر") : t("تسليم")}</SubmitButton>
            </form>

            {driver && (
              <form action={returnVehicle} className="space-y-3 border-t border-slate-200 pt-4">
                <input type="hidden" name="vehicle_id" value={id} />
                <h3 className="font-medium">{t("استلام السيارة من")} {driver.full_name_ar} {t("(بدون تسليم لسائق آخر)")}</h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block text-slate-600">{t("قراءة العداد (كم)")}</span>
                    <input name="odometer" type="number" className={inputCls} />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block text-slate-600">{t("ملاحظات / أضرار")}</span>
                    <input name="notes" className={inputCls} />
                  </label>
                </div>
                <PhotoInputs />
                <SubmitButton className="rounded-lg border border-indigo-700 px-5 py-2.5 text-sm text-indigo-700 hover:bg-indigo-50">{t("استلام")}</SubmitButton>
              </form>
            )}
          </div>
        </Card>
      )}

      <Card title={t("سجل الاستلام والتسليم")}>
        <Table head={[t("السائق"), t("تاريخ الاستلام"), t("العداد عند الاستلام"), t("تاريخ الإرجاع"), t("العداد عند الإرجاع"), t("ملاحظات")]} empty={!history?.length}>
          {(history ?? []).map((h) => {
            const e = h.employees as unknown as { id: string; full_name_ar: string } | null;
            return (
              <tr key={h.id}>
                <Td>{e ? <Link href={`/employees/${e.id}`} className="text-indigo-700 hover:underline">{e.full_name_ar}</Link> : "—"}</Td>
                <Td>{fmt(h.assigned_at)}</Td>
                <Td>{h.odometer_start ?? "—"}</Td>
                <Td>{h.returned_at ? fmt(h.returned_at) : <Badge tone="indigo">{t("معه حالياً")}</Badge>}</Td>
                <Td>{h.odometer_end ?? "—"}</Td>
                <Td>{h.notes ?? ""}</Td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <Card title={t("صور السيارة")}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
          {(photos ?? []).map((p) => (
            <figure key={p.id} className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              {urls.get(p.file_path) && (
                <a href={urls.get(p.file_path)} target="_blank">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls.get(p.file_path)} alt={t(PHOTO_ANGLE_LABELS[p.angle ?? "other"])} className="h-32 w-full object-cover" />
                </a>
              )}
              <figcaption className="flex items-center justify-between p-2 text-xs">
                <span>{t(PHOTO_ANGLE_LABELS[p.angle ?? "other"])} · {new Date(p.taken_at).toLocaleDateString("ar-KW-u-nu-latn")}</span>
                {ctx.can("fleet", "delete") && (
                  <form action={deletePhoto}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="vehicle_id" value={id} />
                    <button className="text-red-600">{t("حذف")}</button>
                  </form>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
        {!photos?.length && <p className="text-sm text-slate-500">{t("لا توجد صور بعد.")}</p>}
        {canEdit && (
          <form action={addPhotos} className="mt-4 space-y-3 rounded-lg bg-slate-50 p-4">
            <input type="hidden" name="vehicle_id" value={id} />
            <PhotoInputs />
            <SubmitButton>{t("رفع الصور")}</SubmitButton>
          </form>
        )}
      </Card>

      <DocumentsPanel entityType="vehicle" entityId={id} companyId={v.company_id} back={`/vehicles/${id}`} />

      {canEdit && (
        <>
          <h2 className="mb-3 text-lg font-semibold">{t("تعديل بيانات السيارة")}</h2>
          <EntityForm sections={VEHICLE_SECTIONS} action={updateVehicle} values={v as Record<string, unknown>} dynamicOptions={opts} hidden={{ id }} />
        </>
      )}
      {ctx.can("fleet", "delete") && (
        <form action={deleteVehicle} className="mt-8">
          <input type="hidden" name="id" value={id} />
          <button className={btnDangerCls}>{t("حذف السيارة نهائياً")}</button>
        </form>
      )}
    </div>
  );
}
