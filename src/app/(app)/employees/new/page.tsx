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
        prefix={
          <fieldset className="card rise p-5 md:p-6">
            <legend className="px-2 text-base font-semibold text-slate-800">{t("الصورة الشخصية")}</legend>
            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">{t("صورة السائق / الموظف (اختياري، حتى 5 ميغابايت)")}</span>
              <input type="file" name="photo" accept="image/*" className="text-sm file:me-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" />
            </label>
          </fieldset>
        }
      />
    </div>
  );
}
