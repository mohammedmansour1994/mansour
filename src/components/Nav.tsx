import Link from "next/link";
import type { Ctx } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/labels";

export function Nav({ ctx }: { ctx: Ctx }) {
  const items: { href: string; label: string; show: boolean }[] = [
    { href: "/", label: "لوحة التحكم", show: true },
    { href: "/employees", label: "الموظفون والسائقون", show: ctx.can("hr", "view") },
    { href: "/groups", label: "المجموعات والمشرفون", show: ctx.can("operations", "view") },
    { href: "/vehicles", label: "الأسطول (السيارات)", show: ctx.can("fleet", "view") },
    { href: "/documents", label: "المستندات", show: ctx.can("documents", "view") },
    { href: "/companies", label: "الشركات", show: ctx.can("admin", "view") },
    { href: "/users", label: "المستخدمون", show: ctx.can("admin", "view") },
    { href: "/settings/permissions", label: "الصلاحيات", show: ctx.can("admin", "view") },
  ];
  return (
    <aside className="flex w-full flex-col bg-teal-900 text-teal-50 md:min-h-screen md:w-64">
      <div className="border-b border-teal-800 p-5">
        <div className="text-xl font-bold">نظام سمو</div>
        <div className="text-xs text-teal-200">سمو العالمية لتوصيل الطلبات</div>
      </div>
      <nav className="flex flex-row flex-wrap gap-1 p-3 md:flex-col">
        {items
          .filter((i) => i.show)
          .map((i) => (
            <Link key={i.href} href={i.href} className="rounded-lg px-3 py-2 text-sm hover:bg-teal-800">
              {i.label}
            </Link>
          ))}
      </nav>
      <div className="mt-auto border-t border-teal-800 p-4 text-sm">
        <div className="font-medium">{ctx.profile.full_name ?? ctx.profile.email}</div>
        <div className="mb-3 text-xs text-teal-200">{ROLE_LABELS[ctx.profile.role]}</div>
        <form action="/auth/signout" method="post">
          <button className="text-xs text-teal-200 underline hover:text-white">تسجيل الخروج</button>
        </form>
      </div>
    </aside>
  );
}
