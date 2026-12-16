import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIONS, MODULES, requirePerm } from "@/lib/auth";
import { ACTION_LABELS, MODULE_LABELS, ROLE_LABELS } from "@/lib/labels";
import { Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { getT } from "@/lib/i18n";

const EDITABLE_ROLES = Object.keys(ROLE_LABELS).filter((r) => r !== "gm");

async function savePermissions(fd: FormData) {
  "use server";
  await requirePerm("admin", "edit");
  const supabase = await createClient();
  const rows = EDITABLE_ROLES.flatMap((role) =>
    MODULES.map((module) => ({
      role,
      module,
      can_view: fd.get(`${role}:${module}:view`) === "on",
      can_create: fd.get(`${role}:${module}:create`) === "on",
      can_edit: fd.get(`${role}:${module}:edit`) === "on",
      can_delete: fd.get(`${role}:${module}:delete`) === "on",
    })),
  );
  const { error } = await supabase.from("role_permissions").upsert(rows);
  if (error) redirect(`/settings/permissions?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/", "layout");
  redirect("/settings/permissions?ok=1");
}

export default async function PermissionsPage({ searchParams }: PageProps<"/settings/permissions">) {
  const t = await getT();
  const ctx = await requirePerm("admin", "view");
  const sp = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("role_permissions").select("*");
  const has = new Set<string>();
  for (const p of data ?? [])
    for (const a of ACTIONS) if (p[`can_${a}`]) has.add(`${p.role}:${p.module}:${a}`);
  const canEdit = ctx.can("admin", "edit");

  return (
    <div>
      <PageHeader module="admin" icon="permissions" title={t("الصلاحيات")} subtitle={t("ما يستطيع كل دور فعله في كل قسم. المدير العام له كل الصلاحيات دائماً.")} />
      <a href="/settings/capabilities" className="mb-4 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 hover:shadow">
        {t("الصلاحيات المالية التفصيلية (طلب، مراجعة، اعتماد، صرف، تقارير) في صفحة مستقلة")}
        <span aria-hidden>←</span>
      </a>
      <Flash ok={sp.ok ? t("تم حفظ الصلاحيات.") : undefined} error={typeof sp.error === "string" ? sp.error : undefined} />
      <form action={savePermissions} className="space-y-6">
        {EDITABLE_ROLES.map((role) => (
          <div key={role} className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 font-semibold">{t(ROLE_LABELS[role])}</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-500">
                  <th className="py-1 text-start font-normal">{t("القسم")}</th>
                  {ACTIONS.map((a) => <th key={a} className="px-3 py-1 font-normal">{t(ACTION_LABELS[a])}</th>)}
                </tr>
              </thead>
              <tbody>
                {MODULES.map((m) => (
                  <tr key={m} className="border-t border-slate-100">
                    <td className="py-1.5">{t(MODULE_LABELS[m])}</td>
                    {ACTIONS.map((a) => (
                      <td key={a} className="text-center">
                        <input type="checkbox" name={`${role}:${m}:${a}`} defaultChecked={has.has(`${role}:${m}:${a}`)} disabled={!canEdit} className="h-4 w-4 accent-indigo-700" />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {role === "supervisor" && <p className="mt-2 text-xs text-slate-500">{t("المشرف يرى دائماً سائقي مجموعاته وسياراتهم فقط، حتى مع صلاحية العرض.")}</p>}
          </div>
        ))}
        {canEdit && <SubmitButton>{t("حفظ الصلاحيات")}</SubmitButton>}
      </form>
    </div>
  );
}
