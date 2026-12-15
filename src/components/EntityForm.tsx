import type { Section } from "@/lib/fields";
import { btnCls, inputCls } from "./ui";
import { SubmitButton } from "./SubmitButton";
import { getT } from "@/lib/i18n";

type Opt = { value: string; label: string };

/**
 * Generic create/edit form built from field definitions.
 * `dynamicOptions` fills selects such as company / group.
 */
export async function EntityForm({
  sections,
  action,
  values = {},
  dynamicOptions = {},
  submitLabel,
  hidden = {},
  prefix,
}: {
  sections: Section[];
  action: (fd: FormData) => Promise<void>;
  values?: Record<string, unknown>;
  dynamicOptions?: Partial<Record<"company" | "group" | "supervisor", Opt[]>>;
  submitLabel?: string;
  hidden?: Record<string, string>;
  prefix?: React.ReactNode;
}) {
  const t = await getT();
  return (
    <form action={action} className="space-y-6">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {prefix}
      {sections.map((s) => (
        <fieldset key={s.title} className="card rise-2 p-5 md:p-6">
          <legend className="px-2 text-base font-semibold text-slate-800">{t(s.title)}</legend>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {s.fields.map((f) => {
              const v = values[f.name];
              const def = v === null || v === undefined ? "" : String(v);
              const opts: Opt[] = f.dynamic
                ? (dynamicOptions[f.dynamic] ?? [])
                : Object.entries(f.options ?? {}).map(([value, label]) => ({ value, label: t(label) }));
              return (
                <label key={f.name} className={`block ${f.span === 2 ? "md:col-span-2 lg:col-span-3" : ""}`}>
                  <span className="mb-1 block text-sm text-slate-600">
                    {t(f.label)}
                    {f.required && <span className="text-red-600"> *</span>}
                  </span>
                  {f.type === "select" ? (
                    <select name={f.name} defaultValue={def} required={f.required} className={inputCls}>
                      {!f.required && <option value="">—</option>}
                      {opts.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea name={f.name} defaultValue={def} rows={3} className={inputCls} />
                  ) : (
                    <input
                      name={f.name}
                      type={f.type}
                      step={f.type === "number" ? "any" : undefined}
                      defaultValue={def}
                      required={f.required}
                      dir={f.type === "tel" || f.type === "email" ? "ltr" : undefined}
                      className={inputCls}
                    />
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <SubmitButton className={btnCls}>{submitLabel ?? t("حفظ")}</SubmitButton>
    </form>
  );
}
