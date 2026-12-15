"use client";

import { useState } from "react";

type Opt = { value: string; label: string };
const cls =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10";

/** Payee picker: an employee/driver, a party (supplier…), or a free-text name. */
export function PayeeFields({
  employees,
  parties,
  labels,
  initial,
}: {
  employees: Opt[];
  parties: Opt[];
  labels: { type: string; employee: string; party: string; other: string; name: string; choose: string };
  initial: { payee_type?: string | null; employee_id?: string | null; party_id?: string | null; payee_name?: string | null };
}) {
  const [type, setType] = useState(initial.payee_type || "employee");
  const opt = (v: string, l: string) => (
    <label
      key={v}
      className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
        type === v ? "border-brand bg-brand-50 text-brand" : "border-slate-200 text-slate-600 hover:bg-slate-50"
      }`}
    >
      <input type="radio" name="payee_type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
      {l}
    </label>
  );
  return (
    <div className="md:col-span-2">
      <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{labels.type}</span>
      <div className="mb-3 flex flex-wrap gap-2">
        {opt("employee", labels.employee)}
        {opt("party", labels.party)}
        {opt("other", labels.other)}
      </div>
      {type === "employee" && (
        <select name="employee_id" required defaultValue={initial.employee_id ?? ""} className={cls}>
          <option value="">{labels.choose}</option>
          {employees.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
      {type === "party" && (
        <select name="party_id" required defaultValue={initial.party_id ?? ""} className={cls}>
          <option value="">{labels.choose}</option>
          {parties.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
      {type === "other" && <input name="payee_name" required defaultValue={initial.payee_name ?? ""} placeholder={labels.name} className={cls} />}
    </div>
  );
}
