import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { signedUrls } from "@/lib/storage";
import { ENTITY_LABELS } from "@/lib/labels";
import { dateInDays, upcomingExpiries } from "@/lib/expiries";
import { Card, ExpiryBadge, PageHeader, Table, Td, btnSecondaryCls, inputCls } from "@/components/ui";

export default async function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  const ctx = await requirePerm("documents", "view");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.replace(/[,()%*\\.:]/g, " ").trim() : "";
  const entity = typeof sp.entity === "string" ? sp.entity : "";
  const expiring = sp.expiring === "1";
  const supabase = await createClient();

  let query = supabase.from("documents").select("*").order("created_at", { ascending: false }).limit(300);
  if (q) query = query.or(["doc_type", "doc_no", "file_name", "notes"].map((c) => `${c}.ilike.*${q}*`).join(","));
  if (entity) query = query.eq("entity_type", entity);
  if (expiring) query = query.lte("expiry_date", dateInDays(30)).order("expiry_date");
  const [{ data: docs }, expiries] = await Promise.all([query, expiring ? upcomingExpiries(ctx, 30) : Promise.resolve([])]);

  // Names of the records each document belongs to
  const empIds = (docs ?? []).filter((d) => d.entity_type === "employee").map((d) => d.entity_id);
  const vehIds = (docs ?? []).filter((d) => d.entity_type === "vehicle").map((d) => d.entity_id);
  const [{ data: emps }, { data: vehs }] = await Promise.all([
    empIds.length ? supabase.from("employees").select("id, full_name_ar").in("id", empIds) : Promise.resolve({ data: [] }),
    vehIds.length ? supabase.from("vehicles").select("id, plate_no").in("id", vehIds) : Promise.resolve({ data: [] }),
  ]);
  const names = new Map<string, string>();
  for (const e of (emps ?? []) as { id: string; full_name_ar: string }[]) names.set(e.id, e.full_name_ar);
  for (const v of (vehs ?? []) as { id: string; plate_no: string }[]) names.set(v.id, `سيارة ${v.plate_no}`);
  for (const c of ctx.companies) names.set(c.id, c.name);
  const urls = await signedUrls(supabase, (docs ?? []).map((d) => d.file_path).filter(Boolean));
  const href = (t: string, id: string) => (t === "employee" ? `/employees/${id}` : t === "vehicle" ? `/vehicles/${id}` : `/companies/${id}`);

  return (
    <div>
      <PageHeader title="المستندات" subtitle="لإضافة مستند افتح ملف الموظف أو السيارة أو الشركة" />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="بحث في المستندات…" className={`${inputCls} max-w-xs`} />
        <select name="entity" defaultValue={entity} className={`${inputCls} max-w-[10rem]`}>
          <option value="">الكل</option>
          {Object.entries(ENTITY_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="expiring" value="1" defaultChecked={expiring} /> المنتهي وما ينتهي خلال 30 يوماً
        </label>
        <button className={btnSecondaryCls}>تصفية</button>
      </form>

      {expiring && expiries.length > 0 && (
        <Card title="تواريخ انتهاء من بيانات الموظفين والسيارات">
          <Table head={["البند", "الخاص بـ", "تاريخ الانتهاء"]}>
            {expiries.filter((e) => e.who !== "مستند").map((e, i) => (
              <tr key={i}>
                <Td>{e.label}</Td>
                <Td><Link href={e.href} className="text-teal-700 hover:underline">{e.who}</Link></Td>
                <Td><ExpiryBadge date={e.date} /></Td>
              </tr>
            ))}
          </Table>
        </Card>
      )}

      <Table head={["النوع", "الخاص بـ", "الرقم", "تاريخ الانتهاء", "الملف", "أضيف في"]} empty={!docs?.length}>
        {(docs ?? []).map((d) => (
          <tr key={d.id}>
            <Td>{d.doc_type}</Td>
            <Td><Link href={href(d.entity_type, d.entity_id)} className="text-teal-700 hover:underline">{names.get(d.entity_id) ?? ENTITY_LABELS[d.entity_type]}</Link></Td>
            <Td>{d.doc_no ?? "—"}</Td>
            <Td><ExpiryBadge date={d.expiry_date} /></Td>
            <Td>{d.file_path && urls.get(d.file_path) ? <a href={urls.get(d.file_path)} target="_blank" className="text-teal-700 underline">{d.file_name ?? "فتح"}</a> : "—"}</Td>
            <Td>{new Date(d.created_at).toLocaleDateString("ar-KW")}</Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
