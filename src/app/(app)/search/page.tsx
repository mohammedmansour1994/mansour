import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { Card, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { buildModules, findScreens } from "@/lib/nav";

type Hit = { href: string; title: string; sub: string };

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const { t, lang } = await getI18n();
  const raw = typeof sp.q === "string" ? sp.q : "";
  // strip characters that have meaning in PostgREST filter syntax
  const q = raw.replace(/[,()%*\\.:]/g, " ").trim();
  const supabase = await createClient();
  const like = (cols: string[]) => cols.map((c) => `${c}.ilike.*${q}*`).join(",");

  const groups: { title: string; icon: string; hits: Hit[] }[] = [];
  // screens of the menu, so a page can be opened by typing its name
  groups.push({ title: t("الشاشات"), icon: "apps", hits: findScreens(buildModules(ctx, t), raw).map((s) => ({ href: s.href, title: s.label, sub: s.module })) });
  if (q) {
    const [emps, vehs, grps, jes] = await Promise.all([
      ctx.can("hr", "view")
        ? supabase.from("employees").select("id, full_name_ar, full_name_en, employee_no, phone, job_type").or(like(["full_name_ar", "full_name_en", "phone", "civil_id", "employee_no"])).limit(20)
        : Promise.resolve({ data: [] }),
      ctx.can("fleet", "view")
        ? supabase.from("vehicles").select("id, plate_no, make, model").or(like(["plate_no", "make", "model", "chassis_no"])).limit(20)
        : Promise.resolve({ data: [] }),
      ctx.can("operations", "view")
        ? supabase.from("driver_groups").select("id, name, area").or(like(["name", "area"])).limit(20)
        : Promise.resolve({ data: [] }),
      ctx.can("finance", "view")
        ? /^\d+$/.test(q)
          ? supabase.from("journal_entries").select("id, entry_no, description, entry_date").eq("entry_no", Number(q)).limit(5)
          : supabase.from("journal_entries").select("id, entry_no, description, entry_date").or(like(["description", "reference"])).limit(20)
        : Promise.resolve({ data: [] }),
    ]);
    type E = { id: string; full_name_ar: string; full_name_en: string | null; employee_no: string | null; phone: string | null };
    type V = { id: string; plate_no: string; make: string | null; model: string | null };
    type G = { id: string; name: string; area: string | null };
    type J = { id: string; entry_no: number; description: string; entry_date: string };
    groups.push(
      {
        title: t("الموظفون والسائقون"),
        icon: "employees",
        hits: ((emps.data ?? []) as E[]).map((e) => ({
          href: `/employees/${e.id}`,
          title: lang === "en" ? e.full_name_en || e.full_name_ar : e.full_name_ar,
          sub: [e.employee_no, e.phone].filter(Boolean).join(" · "),
        })),
      },
      {
        title: t("الأسطول"),
        icon: "vehicles",
        hits: ((vehs.data ?? []) as V[]).map((v) => ({ href: `/vehicles/${v.id}`, title: v.plate_no, sub: [v.make, v.model].filter(Boolean).join(" ") })),
      },
      {
        title: t("المجموعات"),
        icon: "groups",
        hits: ((grps.data ?? []) as G[]).map((g) => ({ href: `/groups/${g.id}`, title: g.name, sub: g.area ?? "" })),
      },
      {
        title: t("القيود اليومية"),
        icon: "journal",
        hits: ((jes.data ?? []) as J[]).map((j) => ({ href: `/finance/journal/${j.id}`, title: `#${j.entry_no} ${j.description}`, sub: j.entry_date })),
      },
    );
  }
  const found = groups.filter((g) => g.hits.length);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader module="home" icon="search" title={t("البحث")} subtitle={q ? `${t("نتائج البحث عن")} «${raw}»` : undefined} />
      <form className="mb-6">
        <input
          name="q"
          defaultValue={raw}
          autoFocus
          placeholder={t("ابحث عن شاشة، موظف، سائق، سيارة…")}
          className="h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base shadow-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
        />
      </form>
      {q && !found.length && <p className="py-10 text-center text-sm text-slate-500">{t("لا توجد نتائج.")}</p>}
      {found.map((g) => (
        <Card key={g.title} title={g.title}>
          <ul className="divide-y divide-slate-100">
            {g.hits.map((h) => (
              <li key={h.href}>
                <Link href={h.href} className="flex items-center gap-3 rounded-lg px-2 py-2.5 transition hover:bg-slate-50">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-500">
                    <Icon name={g.icon} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-800">{h.title}</span>
                    {h.sub && <span className="block truncate text-xs text-slate-500">{h.sub}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
