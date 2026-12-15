import { requirePerm } from "@/lib/auth";
import { formOptions } from "@/lib/options";
import { EMPLOYEE_SECTIONS } from "@/lib/fields";
import { EntityForm } from "@/components/EntityForm";
import { Flash, PageHeader } from "@/components/ui";
import { createEmployee } from "../actions";
import { getT } from "@/lib/i18n";

export default async function NewEmployeePage({ searchParams }: PageProps<"/employees/new">) {
  const t = await getT();
  await requirePerm("hr", "create");
  const sp = await searchParams;
  const opts = await formOptions();
  const type = typeof sp.type === "string" ? sp.type : "driver";
  return (
    <div>
      <PageHeader module="hr" icon="employees" title={t("إضافة موظف / سائق")} />
      <Flash error={typeof sp.error === "string" ? sp.error : undefined} />
      <EntityForm
        sections={EMPLOYEE_SECTIONS}
        action={createEmployee}
        dynamicOptions={opts}
        values={{ job_type: type, status: "active", company_id: opts.company[0]?.value }}
        submitLabel={t("إضافة")}
      />
    </div>
  );
}
