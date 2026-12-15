import { createClient } from "@/lib/supabase/server";
import { getCtx } from "@/lib/auth";
import { signedUrls } from "@/lib/storage";
import { addDocument, deleteDocument } from "@/lib/document-actions";
import { DOC_TYPES } from "@/lib/labels";
import { Card, ExpiryBadge, Table, Td, btnDangerCls, inputCls } from "./ui";
import { SubmitButton } from "./SubmitButton";

export async function DocumentsPanel({
  entityType,
  entityId,
  companyId,
  back,
}: {
  entityType: "employee" | "vehicle" | "company";
  entityId: string;
  companyId: string;
  back: string;
}) {
  const ctx = await getCtx();
  if (!ctx.can("documents", "view")) return null;
  const supabase = await createClient();
  const { data: docs } = await supabase
    .from("documents")
    .select("*")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .order("created_at", { ascending: false });
  const urls = await signedUrls(supabase, (docs ?? []).map((d) => d.file_path).filter(Boolean));

  return (
    <Card title="المستندات والأوراق">
      <Table head={["النوع", "الرقم", "تاريخ الانتهاء", "الملف", "ملاحظات", ""]} empty={!docs?.length}>
        {(docs ?? []).map((d) => (
          <tr key={d.id}>
            <Td>{d.doc_type}</Td>
            <Td>{d.doc_no ?? "—"}</Td>
            <Td>
              <ExpiryBadge date={d.expiry_date} />
            </Td>
            <Td>
              {d.file_path && urls.get(d.file_path) ? (
                <a href={urls.get(d.file_path)} target="_blank" className="text-teal-700 underline">
                  {d.file_name ?? "فتح"}
                </a>
              ) : (
                "—"
              )}
            </Td>
            <Td className="max-w-xs truncate">{d.notes ?? ""}</Td>
            <Td>
              {ctx.can("documents", "delete") && (
                <form action={deleteDocument}>
                  <input type="hidden" name="id" value={d.id} />
                  <input type="hidden" name="back" value={back} />
                  <button className={btnDangerCls}>حذف</button>
                </form>
              )}
            </Td>
          </tr>
        ))}
      </Table>

      {ctx.can("documents", "create") && (
        <form action={addDocument} className="mt-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 md:grid-cols-3">
          <input type="hidden" name="entity_type" value={entityType} />
          <input type="hidden" name="entity_id" value={entityId} />
          <input type="hidden" name="company_id" value={companyId} />
          <input type="hidden" name="back" value={back} />
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">نوع المستند</span>
            <select name="doc_type" className={inputCls}>
              {DOC_TYPES[entityType].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">رقم المستند</span>
            <input name="doc_no" className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">تاريخ الإصدار</span>
            <input name="issue_date" type="date" className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">تاريخ الانتهاء</span>
            <input name="expiry_date" type="date" className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">الملف (صورة أو PDF)</span>
            <input name="file" type="file" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" capture="environment" className="text-sm" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-600">ملاحظات</span>
            <input name="notes" className={inputCls} />
          </label>
          <div className="md:col-span-3">
            <SubmitButton>إضافة المستند</SubmitButton>
          </div>
        </form>
      )}
    </Card>
  );
}
