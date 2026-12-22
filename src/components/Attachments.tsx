import { createClient } from "@/lib/supabase/server";
import { getI18n } from "@/lib/i18n";
import { signedUrls } from "@/lib/storage";
import { addAttachments, deleteAttachment } from "@/app/(app)/finance/spend-actions";
import { Card, btnSecondaryCls } from "./ui";
import { Icon } from "./Icon";

/** Supporting documents of a request / voucher / journal entry: several files each, opened in a new tab. */
export async function Attachments({
  entityType,
  entityIds,
  companyId,
  back,
  canAdd,
  canDelete,
  title,
}: {
  entityType: "payment_request" | "voucher" | "journal_entry" | "invoice";
  entityIds: { type: string; id: string }[];
  companyId: string;
  back: string;
  canAdd: boolean;
  canDelete?: boolean;
  title?: string;
}) {
  const { t, date } = await getI18n();
  const supabase = await createClient();
  const all = await Promise.all(
    entityIds.map(({ type, id }) =>
      supabase.from("attachments").select("*").eq("entity_type", type).eq("entity_id", id).order("uploaded_at"),
    ),
  );
  const files = all.flatMap((r) => r.data ?? []);
  const urls = await signedUrls(supabase, files.map((f) => f.file_path));
  const mainId = entityIds[0]?.id;
  const kb = (b: number | null) => (b == null ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const isImg = (m: string | null, name: string | null) => /^image\//.test(m ?? "") || /\.(png|jpe?g|webp|gif)$/i.test(name ?? "");

  return (
    <Card title={title ?? t("المستندات المؤيدة")} subtitle={`${files.length} ${t("ملف")}`}>
      {files.length ? (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5">
              <a href={urls.get(f.file_path)} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-3">
                {isImg(f.mime_type, f.file_name) && urls.get(f.file_path) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls.get(f.file_path)} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-600">
                    <Icon name="documents" className="h-5 w-5" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-800">{f.file_name ?? t("مستند")}</span>
                  <span className="block text-xs text-slate-500">{kb(f.size_bytes)} · {date(f.uploaded_at)}</span>
                </span>
              </a>
              {canDelete && (
                <form action={deleteAttachment}>
                  <input type="hidden" name="id" value={f.id} />
                  <input type="hidden" name="back" value={back} />
                  <button className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={t("حذف")}>
                    <Icon name="close" className="h-4 w-4" />
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">{t("لا توجد مستندات مرفقة.")}</p>
      )}
      {canAdd && mainId && (
        <form action={addAttachments} className="mt-4 flex flex-wrap items-center gap-2">
          <input type="hidden" name="entity_type" value={entityType} />
          <input type="hidden" name="entity_id" value={mainId} />
          <input type="hidden" name="company_id" value={companyId} />
          <input type="hidden" name="back" value={back} />
          <input type="file" name="files" multiple required accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" className="min-w-0 flex-1 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" />
          <button className={btnSecondaryCls}>
            <Icon name="plus" className="h-4 w-4" /> {t("إرفاق")}
          </button>
        </form>
      )}
    </Card>
  );
}
