import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { VEHICLE_SECTIONS } from "@/lib/fields";
import { EntityForm } from "@/components/EntityForm";
import { Flash, PageHeader } from "@/components/ui";
import { createVehicle } from "../actions";
import { getT } from "@/lib/i18n";

export default async function NewVehiclePage({ searchParams }: PageProps<"/vehicles/new">) {
  const t = await getT();
  await requirePerm("fleet", "create");
  const sp = await searchParams;
  const opts = await formOptions();
  return (
    <div>
      <PageHeader module="fleet" icon="vehicles" title={t("إضافة سيارة")} subtitle={t("بعد الحفظ يمكنك تسليمها لسائق مع الصور")} />
      <Flash error={typeof sp.error === "string" ? sp.error : undefined} />
      <EntityForm
        sections={VEHICLE_SECTIONS}
        action={createVehicle}
        dynamicOptions={opts}
        values={{ vehicle_type: "car", status: "active", ownership: "rented", company_id: opts.company[0]?.value }}
        submitLabel={t("إضافة")}
      />
    </div>
  );
}
