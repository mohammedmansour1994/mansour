/** A number typed by a person: Arabic digits, the Arabic decimal mark and thousands separators are accepted. */
export function parseNum(v: unknown): number {
  const s = String(v ?? "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/[,٬\s]/g, "");
  const n = Number(s);
  return s !== "" && Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
}
