import Link from "next/link";
import { RecordElsewhere } from "@/components/RecordElsewhere";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { EMP_STATUS_LABELS } from "@/lib/labels";
import { Badge, Card, Flash, PageHeader, Table, Td, btnDangerCls, btnSecondaryCls, inputCls } from "@/components/ui";
import { GroupFields } from "@/components/GroupFields";
import { SubmitButton } from "@/components/SubmitButton";
import { deleteGroup, setDriverGroup, updateGroup } from "../actions";
import { getT } from "@/lib/i18n";

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">) {
  const t = await getT();
  const ctx = await requirePerm("operations", "view");
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: g } = await supabase.from("driver_groups").select("*").eq("id", id).maybeSingle();
  if (!g) return <RecordElsewhere table="driver_groups" id={id} back={`/groups/${id}`} />;

  const [{ data: drivers }, { data: sup }, { data: others }, opts] = await Promise.all([
    supabase.from("employees").select("id, full_name_ar, phone, status, talabat_account, keeta_account").eq("group_id", id).order("full_name_ar"),
    g.supervisor_id
      ? supabase.from("employees").select("id, full_name_ar, phone, whatsapp").eq("id", g.supervisor_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("employees")
      .select("id, full_name_ar")
      .eq("job_type", "driver")
      .neq("status", "terminated")
      .or(`group_id.is.null,group_id.neq.${id}`)
      .order("full_name_ar"),
    formOptions(),
  ]);
  const { data: vehicles } = drivers?.length
    ? await supabase.from("vehicles").select("plate_no, current_driver_id").in("current_driver_id", drivers.map((d) => d.id))
    : { data: [] as { plate_no: string; current_driver_id: string }[] };
  const vMap = new Map((vehicles ?? []).map((v) => [v.current_driver_id, v.plate_no]));
  const canMove = ctx.can("hr", "edit");
  const canEditGroup = ctx.can("operations", "edit") && ctx.profile.role !== "supervisor";
  const back = `/groups/${id}`;

  return (
    <div>
      <PageHeader module="operations" icon="groups" title={g.name} subtitle={`${drivers?.length ?? 0} ${t("سائق")}${g.area ? " · " + g.area : ""}`} />
      <Flash ok={sp.ok ? t("تم الحفظ.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />

      <Card title={t("المشرف المسؤول")}>
        {sup ? (
          <div className="flex flex-wrap gap-6 text-sm">
            <span className="font-medium">{sup.full_name_ar}</span>
            <span dir="ltr">{sup.phone ?? ""}</span>
            {sup.whatsapp && <a className="text-indigo-700 underline" href={`https://wa.me/${sup.whatsapp.replace(/\D/g, "")}`} target="_blank">{t("واتساب")}</a>}
          </div>
        ) : (
          <p className="text-sm text-slate-500">{t("لم يُحدَّد مشرف لهذه المجموعة.")}</p>
        )}
      </Card>

      <Table head={[t("السائق"), t("الهاتف"), t("الحالة"), t("السيارة"), t("حساب طلبات"), t("حساب كيتا"), ""]} empty={!drivers?.length}>
        {(drivers ?? []).map((d) => (
          <tr key={d.id}>
            <Td><Link href={`/employees/${d.id}`} className="text-indigo-700 hover:underline">{d.full_name_ar}</Link></Td>
            <Td><span dir="ltr">{d.phone ?? "—"}</span></Td>
            <Td><Badge tone={d.status === "active" ? "green" : "amber"}>{t(EMP_STATUS_LABELS[d.status])}</Badge></Td>
            <Td>{vMap.get(d.id) ?? "—"}</Td>
            <Td>{d.talabat_account ?? "—"}</Td>
            <Td>{d.keeta_account ?? "—"}</Td>
            <Td>
              {canMove && (
                <form action={setDriverGroup}>
                  <input type="hidden" name="employee_id" value={d.id} />
                  <input type="hidden" name="group_id" value="" />
                  <input type="hidden" name="back" value={back} />
                  <button className={btnDangerCls}>{t("إخراج من المجموعة")}</button>
                </form>
              )}
            </Td>
          </tr>
        ))}
      </Table>

      {canMove && (others?.length ?? 0) > 0 && (
        <form action={setDriverGroup} className="mt-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="group_id" value={id} />
          <input type="hidden" name="back" value={back} />
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">{t("إضافة سائق أو نقله إلى هذه المجموعة")}</span>
            <select name="employee_id" className={inputCls}>
              {(others ?? []).map((o) => (
                <option key={o.id} value={o.id}>{o.full_name_ar}</option>
              ))}
            </select>
          </label>
          <SubmitButton className={btnSecondaryCls}>{t("إضافة")}</SubmitButton>
        </form>
      )}

      {canEditGroup && (
        <div className="mt-8">
          <Card title={t("تعديل المجموعة")}>
            <form action={updateGroup} className="space-y-4">
              <input type="hidden" name="id" value={id} />
              <GroupFields values={g} companies={opts.company} supervisors={opts.supervisor} />
              <SubmitButton>{t("حفظ")}</SubmitButton>
            </form>
          </Card>
          {ctx.can("operations", "delete") && (
            <form action={deleteGroup}>
              <input type="hidden" name="id" value={id} />
              <button className={btnDangerCls}>{t("حذف المجموعة (يبقى السائقون بدون مجموعة)")}</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
