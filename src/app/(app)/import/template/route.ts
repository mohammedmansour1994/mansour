import { getCtx } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { buildTemplate, canImport, isKind, KINDS } from "@/lib/import";
import { loadLookups } from "../data";

/** Download an empty Excel template for one kind of data. */
export async function GET(req: Request) {
  const kind = new URL(req.url).searchParams.get("kind");
  if (!isKind(kind)) return new Response("unknown kind", { status: 400 });
  const ctx = await getCtx();
  if (!canImport(ctx, kind)) return new Response("forbidden", { status: 403 });
  const { t, lang } = await getI18n();
  const buf = await buildTemplate(kind, t, lang, await loadLookups(ctx));
  const name = `sumou-${kind}-template.xlsx`;
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(t(KINDS[kind].title) + ".xlsx")}`,
      "Cache-Control": "no-store",
    },
  });
}
