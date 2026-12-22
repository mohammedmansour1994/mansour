import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requirePerm } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { sp1, todayIso } from "@/lib/gl";
import { DIRECTIONS, settlement, payments, type Allocation, type NoteRow } from "@/lib/invoices";
import { signedUrls } from "@/lib/storage";
import { Badge, ButtonLink, Flash, Kpi, PageHeader } from "@/components/ui";
import { Icon } from "@/components/Icon";

const sel = "h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-brand";

/** Invoice archive: choose the year and the month, see each invoice's scan and amount. */
export default async function InvoicesPage({ searchParams }: PageProps<"/finance/invoices">) {
  const ctx = await requirePerm("finance", "view");
  const sp = await searchParams;
  const { t, lang, locale, money, date } = await getI18n();
  const supabase = await createClient();
  const thisYear = Number(todayIso().slice(0, 4));
  const y = Number(sp1(sp, "year"));
  const year = y >= 2000 && y <= 2100 ? y : thisYear;
  const m = Number(sp1(sp, "month"));
  const month = m >= 1 && m <= 12 ? m : 0;
  const dir = ["sales", "purchase"].includes(sp1(sp, "dir")) ? sp1(sp, "dir") : "";
  const party = /^[0-9a-f-]{36}$/i.test(sp1(sp, "party")) ? sp1(sp, "party") : "";
  const mm = (n: number) => String(n).padStart(2, "0");

  let q = supabase
    .from("invoices")
    .select("id, serial, direction, period, invoice_date, reference, description, amount, status, entry_id, parties(name, name_en), vouchers(amount, status), voucher_allocations(amount, vouchers(status)), invoice_notes(kind, amount, status, journal_entries(status))")
    .gte("period", month ? `${year}-${mm(month)}-01` : `${year}-01-01`)
    .lte("period", month ? `${year}-${mm(month)}-01` : `${year}-12-01`)
    .order("period", { ascending: false })
    .order("invoice_date", { ascending: false })
    .limit(500);
  if (dir) q = q.eq("direction", dir);
  if (party) q = q.eq("party_id", party);
  const [{ data, error }, { data: sums }, { data: parties }] = await Promise.all([
    q,
    supabase.rpc("invoice_months", { p_company: ctx.company?.id, p_direction: dir || null, p_party: party || null }),
    supabase.from("parties").select("id, name, name_en").order("name"),
  ]);
  type Row = NonNullable<typeof data>[number];
  const rows = data ?? [];
  const { data: files } = rows.length
    ? await supabase.from("attachments").select("entity_id, file_path, mime_type").eq("entity_type", "invoice").in("entity_id", rows.map((r) => r.id)).order("uploaded_at")
    : { data: [] };
  const scans = new Map<string, { file_path: string; mime_type: string | null }[]>();
  for (const f of files ?? []) scans.set(f.entity_id, [...(scans.get(f.entity_id) ?? []), f]);
  const urls = await signedUrls(supabase, [...scans.values()].map((l) => l[0]).filter((f) => f.mime_type?.startsWith("image/")).map((f) => f.file_path));

  const months = Array.from({ length: 12 }, () => ({ n: 0, total: 0 }));
  const years = new Set([year, thisYear]);
  for (const r of (sums ?? []) as { period: string; n: number; total: number }[]) {
    years.add(Number(r.period.slice(0, 4)));
    if (Number(r.period.slice(0, 4)) !== year) continue;
    const c = months[Number(r.period.slice(5, 7)) - 1];
    c.n += Number(r.n);
    c.total += Number(r.total);
  }
  for (let k = 2020; k <= thisYear; k++) years.add(k);
  const live = rows.filter((r) => r.status === "active");
  const sum = (d: string) => live.filter((r) => r.direction === d).reduce((s, r) => s + Number(r.amount), 0);
  const url = (o: { month?: number }) => {
    const p = new URLSearchParams({ year: String(year) });
    if (o.month) p.set("month", String(o.month));
    if (dir) p.set("dir", dir);
    if (party) p.set("party", party);
    return `/finance/invoices?${p}`;
  };
  const monthName = (n: number, style: "long" | "short" = "long") => new Date(2024, n - 1, 1).toLocaleDateString(locale, { month: style });
  const add = `/finance/invoices/new?year=${year}${month ? `&month=${month}` : ""}${dir ? `&dir=${dir}` : ""}${party ? `&party=${party}` : ""}`;
  const partyOf = (r: Row) => r.parties as unknown as { name: string; name_en: string | null } | null;

  return (
    <div>
      <PageHeader
        module="finance"
        icon="receipt"
        title={t("أرشيف الفواتير")}
        subtitle={t("اختر السنة والشهر، وتظهر لك الفاتورة بصورتها ومبلغها")}
        actions={ctx.can("finance", "create") && <ButtonLink href={add} icon="plus">{t("إضافة فاتورة")}</ButtonLink>}
      />
      <Flash ok={sp.ok ? t("تم الحفظ") : undefined} error={sp1(sp, "error") || (error ? t("تعذّر تحميل الفواتير. حاول مرة أخرى.") : undefined)} />

      <form className="card mb-5 grid grid-cols-2 gap-2 p-3 sm:flex sm:flex-wrap sm:items-center">
        <select name="year" defaultValue={year} className={sel} aria-label={t("السنة")}>
          {[...years].sort((a, b) => b - a).map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <select name="month" defaultValue={month || ""} className={sel} aria-label={t("الشهر")}>
          <option value="">{t("كل الشهور")}</option>
          {months.map((_, i) => <option key={i} value={i + 1}>{i + 1} · {monthName(i + 1)}</option>)}
        </select>
        <select name="party" defaultValue={party} className={sel} aria-label={t("العميل أو المورد")}>
          <option value="">{t("كل العملاء والموردين")}</option>
          {(parties ?? []).map((p) => <option key={p.id} value={p.id}>{lang === "en" ? p.name_en || p.name : p.name}</option>)}
        </select>
        <select name="dir" defaultValue={dir} className={sel} aria-label={t("النوع")}>
          <option value="">{t("كل الفواتير")}</option>
          {Object.entries(DIRECTIONS).map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}
        </select>
        <button className="col-span-2 h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-white transition hover:bg-ink-2">{t("عرض")}</button>
      </form>

      <nav aria-label={t("الشهر")} className="mb-6 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {months.map((c, i) => {
          const on = month === i + 1;
          return (
            <Link key={i} href={url({ month: on ? undefined : i + 1 })} aria-current={on ? "true" : undefined}
              className={`rounded-2xl border p-3 transition ${on ? "border-brand bg-brand text-white" : c.n ? "border-slate-200 bg-white hover:border-brand" : "border-dashed border-slate-200 bg-white/60"}`}>
              <span className={`flex items-center justify-between text-sm font-bold ${on ? "" : "text-slate-800"}`}>
                {monthName(i + 1)}
                {c.n > 0 && <span className={`num rounded-full px-2 text-xs ${on ? "bg-white/25" : "bg-slate-100 text-slate-600"}`}>{c.n}</span>}
              </span>
              <span className={`num mt-1 block text-xs ${on ? "text-white/90" : "text-slate-500"}`}>{c.n ? money(c.total) : "—"}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi module="finance" icon="receipt" label={month ? `${monthName(month)} ${year}` : `${t("سنة")} ${year}`} value={`${live.length} ${t("فاتورة")}`} />
        <Kpi module="finance" icon="dn" label={t("فواتير علينا")} value={money(sum("purchase"))} />
        <Kpi module="finance" icon="up" label={t("فواتير لنا")} value={money(sum("sales"))} />
      </div>

      {rows.length ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const f = scans.get(r.id) ?? [];
            const img = f[0] && urls.get(f[0].file_path);
            const p = partyOf(r);
            const { left } = settlement(r.amount, payments(r.vouchers, r.voucher_allocations as unknown as Allocation[]), r.invoice_notes as unknown as NoteRow[]);
            return (
              <li key={r.id}>
                <Link href={`/finance/invoices/${r.id}`} className={`card flex h-full gap-4 overflow-hidden p-3 transition hover:ring-2 hover:ring-brand/40 ${r.status === "cancelled" ? "opacity-60" : ""}`}>
                  <span className="grid h-32 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-slate-100 text-slate-400">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt={t("صورة الفاتورة")} loading="lazy" className="h-full w-full object-cover" />
                    ) : f.length ? (
                      <span className="text-center text-xs font-bold text-rose-600"><Icon name="documents" className="mx-auto mb-1 h-8 w-8" />PDF</span>
                    ) : (
                      <span className="px-2 text-center text-[11px]"><Icon name="camera" className="mx-auto mb-1 h-6 w-6" />{t("بدون صورة")}</span>
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-bold text-slate-900">{p ? (lang === "en" ? p.name_en || p.name : p.name) : "—"}</span>
                    <span className="num mt-0.5 text-xl font-extrabold text-slate-900">{money(r.amount)}</span>
                    <span className="mt-1 truncate text-xs text-slate-500">{r.description || r.reference || r.serial}</span>
                    <span className="num text-xs text-slate-500">{date(r.invoice_date)}</span>
                    <span className="mt-auto flex flex-wrap gap-1 pt-2">
                      <Badge tone={r.direction === "sales" ? "green" : "amber"}>{t(DIRECTIONS[r.direction])}</Badge>
                      {r.status === "cancelled" ? <Badge tone="red">{t("ملغاة")}</Badge>
                        : r.entry_id && (left <= 0 ? <Badge tone="blue">{r.direction === "sales" ? t("محصّلة") : t("مدفوعة")}</Badge> : <Badge tone="slate">{`${t("المتبقي")} ${money(left)}`}</Badge>)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="card grid place-items-center gap-3 p-10 text-center">
          <Icon name="receipt" className="h-10 w-10 text-slate-300" />
          <p className="text-sm text-slate-500">{t("لا توجد فواتير هنا بعد.")}</p>
          {ctx.can("finance", "create") && <ButtonLink href={add} icon="plus">{t("إضافة فاتورة")}</ButtonLink>}
        </div>
      )}
    </div>
  );
}
