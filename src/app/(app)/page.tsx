import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { upcomingExpiries } from "@/lib/expiries";
import { Card, ExpiryBadge, Flash, PageHeader, Table, Td } from "@/components/ui";

async function count(q: PromiseLike<{ count: number | null }>) {
  return (await q).count ?? 0;
}

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const ctx = await getCtx();
  const sp = await searchParams;
  const supabase = await createClient();
  const head = { count: "exact" as const, head: true };

  const [drivers, staff, groups, vehicles, unassigned, expiries] = await Promise.all([
    ctx.can("hr", "view") ? count(supabase.from("employees").select("id", head).eq("job_type", "driver").eq("status", "active")) : 0,
    ctx.can("hr", "view") ? count(supabase.from("employees").select("id", head).neq("job_type", "driver").eq("status", "active")) : 0,
    ctx.can("operations", "view") ? count(supabase.from("driver_groups").select("id", head)) : 0,
    ctx.can("fleet", "view") ? count(supabase.from("vehicles").select("id", head).neq("status", "returned")) : 0,
    ctx.can("fleet", "view") ? count(supabase.from("vehicles").select("id", head).is("current_driver_id", null).eq("status", "active")) : 0,
    upcomingExpiries(ctx, 30),
  ]);

  const tiles = [
    { label: "سائقون نشطون", value: drivers, href: "/employees?type=driver&status=active", show: ctx.can("hr", "view") },
    { label: "مشرفون وإداريون", value: staff, href: "/employees", show: ctx.can("hr", "view") },
    { label: "مجموعات", value: groups, href: "/groups", show: ctx.can("operations", "view") },
    { label: "سيارات", value: vehicles, href: "/vehicles", show: ctx.can("fleet", "view") },
    { label: "سيارات بدون سائق", value: unassigned, href: "/vehicles?status=active", show: ctx.can("fleet", "view") },
    { label: "مستندات تنتهي خلال 30 يوماً", value: expiries.length, href: "/documents?expiring=1", show: true },
  ].filter((t) => t.show);

  return (
    <div>
      <PageHeader title={`أهلاً ${ctx.profile.full_name ?? ""}`} subtitle="لوحة التحكم" />
      <Flash error={sp.denied ? "لا تملك صلاحية لفتح تلك الصفحة." : undefined} />
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-teal-500">
            <div className="text-3xl font-bold text-teal-800">{t.value}</div>
            <div className="mt-1 text-sm text-slate-600">{t.label}</div>
          </Link>
        ))}
      </div>

      <Card title="تنبيهات الانتهاء (المنتهي والقريب من الانتهاء)">
        <Table head={["البند", "الخاص بـ", "تاريخ الانتهاء"]} empty={!expiries.length}>
          {expiries.slice(0, 50).map((e, i) => (
            <tr key={i}>
              <Td>{e.label}</Td>
              <Td><Link href={e.href} className="text-teal-700 hover:underline">{e.who}</Link></Td>
              <Td><ExpiryBadge date={e.date} /></Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
