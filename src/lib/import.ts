import "server-only";
import ExcelJS from "exceljs";
import type { Ctx } from "@/lib/auth";
import type { T } from "@/lib/i18n";
import { EMPLOYEE_SECTIONS, VEHICLE_SECTIONS, type Field, type Section } from "@/lib/fields";

/** What can be filled into the system from an Excel sheet. */
export type ImportKind = "employees" | "vehicles" | "manpower";

type KindDef = {
  table: "employees" | "vehicles";
  title: string;
  sections: Section[];
  /** Column that identifies an existing record inside a company (update instead of insert). */
  key: string;
  module: "hr" | "fleet";
  /** Values used when a required choice is left empty. */
  defaults: Record<string, string>;
  sample: Record<string, string | number>;
};

/** The columns of the workforce report (كشف العمالة) from the Public Authority for Manpower. */
const MANPOWER_FIELDS = ["civil_id", "full_name_ar", "company_id", "nationality", "job_title", "hire_date", "work_permit_expiry", "basic_salary"];
const MANPOWER_SECTIONS: Section[] = [
  {
    title: "كشف العمالة",
    fields: MANPOWER_FIELDS.map((n) => {
      const f = EMPLOYEE_SECTIONS.flatMap((x) => x.fields).find((x) => x.name === n)!;
      return n === "civil_id" ? { ...f, required: true } : f;
    }),
  },
];

export const KINDS: Record<ImportKind, KindDef> = {
  employees: {
    table: "employees",
    title: "الموظفون والسائقون",
    sections: EMPLOYEE_SECTIONS,
    key: "employee_no",
    module: "hr",
    defaults: { job_type: "driver", status: "active" },
    sample: {
      full_name_ar: "أحمد محمد علي",
      full_name_en: "Ahmed Mohammed Ali",
      employee_no: "D-0500",
      job_type: "سائق",
      status: "نشط",
      nationality: "مصر",
      phone: "+965 50000000",
      civil_id: "290010112345",
      residency_expiry: "2027-06-30",
      license_expiry: "2027-03-15",
      talabat_account: "TB-12345",
      keeta_account: "KT-67890",
      hire_date: "2026-01-01",
      basic_salary: 150,
    },
  },
  manpower: {
    table: "employees",
    title: "كشف العمالة (القوى العاملة)",
    sections: MANPOWER_SECTIONS,
    key: "civil_id",
    module: "hr",
    defaults: { job_type: "driver", status: "active" },
    sample: {
      civil_id: "290010112345",
      full_name_ar: "أحمد محمد علي",
      nationality: "مصر",
      job_title: "سائق / سيارة خصوصي",
      hire_date: "2026-01-01",
      work_permit_expiry: "2027-01-01",
      basic_salary: 125,
    },
  },
  vehicles: {
    table: "vehicles",
    title: "السيارات",
    sections: VEHICLE_SECTIONS,
    key: "plate_no",
    module: "fleet",
    defaults: { vehicle_type: "car", status: "active", ownership: "rented" },
    sample: {
      plate_no: "12/34567",
      vehicle_type: "سيارة",
      status: "تعمل",
      make: "نيسان",
      model: "صني",
      year: 2024,
      ownership: "مستأجرة",
      rental_company: "شركة التأجير",
      monthly_rent: 140,
      registration_expiry: "2027-02-01",
      insurance_expiry: "2027-02-01",
    },
  },
};

export const isKind = (k: unknown): k is ImportKind => k === "employees" || k === "vehicles" || k === "manpower";

/** Fields that can be imported (photos and the like are not columns). */
export function importFields(kind: ImportKind): Field[] {
  return KINDS[kind].sections.flatMap((s) => s.fields).filter((f) => f.dynamic !== "supervisor");
}

export const norm = (s: string) =>
  s
    .replace(/[*‏‎]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export type Lookups = {
  companies: { id: string; name: string }[];
  groups: { id: string; name: string; company_id: string }[];
};

// ---------------------------------------------------------------- template

/** A ready-to-fill workbook: one header row, an example row, drop-down lists and an instructions sheet. */
export async function buildTemplate(kind: ImportKind, t: T, lang: "ar" | "en", look: Lookups): Promise<Buffer> {
  const def = KINDS[kind];
  const fields = importFields(kind);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Delivery and More";
  wb.created = new Date();

  const ws = wb.addWorksheet(t("البيانات"), { views: [{ rightToLeft: lang === "ar", state: "frozen", ySplit: 1 }] });
  const lists = wb.addWorksheet("lists", { state: "veryHidden" });

  ws.columns = fields.map((f) => ({
    header: t(f.label) + (f.required && f.dynamic !== "company" ? " *" : ""),
    key: f.name,
    width: Math.max(14, t(f.label).length + 6),
    style: f.type === "date" ? { numFmt: "yyyy-mm-dd" } : {},
  }));
  const head = ws.getRow(1);
  head.height = 30;
  head.eachCell((c, i) => {
    const f = fields[i - 1];
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: f.required ? "FF3730A3" : "FF0D1033" } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });

  // example row, written the way a person would type it
  const ex: Record<string, string | number | Date> = {};
  for (const f of fields) {
    const v = def.sample[f.name];
    if (v === undefined) continue;
    ex[f.name] = f.type === "date" && typeof v === "string" ? new Date(v + "T00:00:00Z") : typeof v === "string" ? t(v) : v;
  }
  if (fields.some((f) => f.dynamic === "company") && look.companies[0]) ex.company_id = look.companies[0].name;
  const exRow = ws.addRow(ex);
  exRow.font = { italic: true, color: { argb: "FF6B7280" } };

  // drop-down lists for every choice column
  let listCol = 1;
  const addList = (values: string[]) => {
    const col = lists.getColumn(listCol++);
    values.forEach((v, i) => (lists.getCell(i + 1, col.number).value = v));
    const letter = col.letter;
    return `lists!$${letter}$1:$${letter}$${Math.max(1, values.length)}`;
  };
  fields.forEach((f, i) => {
    let values: string[] | null = null;
    if (f.options) values = Object.values(f.options).map((l) => t(l));
    else if (f.dynamic === "company") values = look.companies.map((c) => c.name);
    else if (f.dynamic === "group") values = [...new Set(look.groups.map((g) => g.name))];
    if (!values || values.length === 0) return;
    const ref = addList(values);
    const letter = ws.getColumn(i + 1).letter;
    for (let r = 2; r <= 2000; r++)
      ws.getCell(`${letter}${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [ref], showErrorMessage: false };
  });

  const help = wb.addWorksheet(t("تعليمات"), { views: [{ rightToLeft: lang === "ar" }] });
  help.columns = [{ width: 110 }];
  [
    t("طريقة التعبئة"),
    "",
    "1. " + t("املأ صفاً واحداً لكل سجل في ورقة البيانات. الصف الرمادي مثال، احذفه أو اكتب فوقه."),
    "2. " + t("الأعمدة المعلّمة بنجمة * مطلوبة. باقي الأعمدة اختيارية."),
    "3. " + t("التواريخ بصيغة سنة-شهر-يوم مثل 2027-06-30، أو يوم/شهر/سنة مثل 30/06/2027."),
    "4. " + t("الأعمدة التي فيها قائمة اختر منها، ويمكن كتابة القيمة بالعربي أو الإنجليزي."),
    "5. " + t("إذا كان الرقم الوظيفي أو رقم اللوحة موجوداً في النظام، يتم تحديث بياناته بدل إضافة سجل جديد."),
    "6. " + t("إذا تُرك عمود الشركة فارغاً تُستخدم الشركة التي تختارها في صفحة الاستيراد."),
    "",
    t(def.title) + " · Delivery and More",
  ].forEach((line, i) => {
    const c = help.getCell(i + 1, 1);
    c.value = line;
    c.alignment = { wrapText: true, vertical: "middle" };
    if (i === 0) c.font = { bold: true, size: 14, color: { argb: "FF3730A3" } };
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ---------------------------------------------------------------- reading

export type PreviewRow = {
  line: number;
  action: "insert" | "update";
  data: Record<string, string | number | null>;
  show: Record<string, string>;
  errors: string[];
};

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    return "";
  }
  return String(v).trim();
}

function toDate(v: ExcelJS.CellValue): string | null | "bad" {
  if (v == null || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") {
    // Excel serial day number
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    return isNaN(d.getTime()) ? "bad" : d.toISOString().slice(0, 10);
  }
  const s = cellText(v).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  return "bad";
}
function iso(y: number, mo: number, d: number) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return "bad" as const;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Read an uploaded workbook into rows ready to save, with the problems of each row.
 * `existing` maps "<company_id>|<normalised key>" to the id of a record already in the system.
 */
export async function readWorkbook(
  kind: ImportKind,
  file: ArrayBuffer,
  t: T,
  look: Lookups,
  defaultCompany: string | null,
  existing: Map<string, string>,
): Promise<{ rows: PreviewRow[]; unknownHeaders: string[]; missingRequired: string[] }> {
  const def = KINDS[kind];
  const fields = importFields(kind);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file);
  const ws = wb.worksheets.find((w) => w.state === "visible" && w.actualRowCount > 0) ?? wb.worksheets[0];
  if (!ws) return { rows: [], unknownHeaders: [], missingRequired: [] };

  // header row: match Arabic label, English label, or the column name
  const byHeader = new Map<string, Field>();
  for (const f of fields) {
    byHeader.set(norm(f.label), f);
    byHeader.set(norm(t(f.label)), f);
    byHeader.set(norm(f.name), f);
  }
  const colField = new Map<number, Field>();
  const unknownHeaders: string[] = [];
  ws.getRow(1).eachCell((c, col) => {
    const h = cellText(c.value);
    if (!h) return;
    const f = byHeader.get(norm(h));
    if (f) colField.set(col, f);
    else unknownHeaders.push(h);
  });
  const present = new Set([...colField.values()].map((f) => f.name));
  const missingRequired = fields
    .filter((f) => f.required && f.dynamic !== "company" && !(f.name in def.defaults) && !present.has(f.name))
    .map((f) => t(f.label));

  const compByName = new Map(look.companies.map((c) => [norm(c.name), c.id]));
  const rows: PreviewRow[] = [];
  const seen = new Set<string>();

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    if (!row.hasValues) continue;
    const data: Record<string, string | number | null> = {};
    const show: Record<string, string> = {};
    const errors: string[] = [];
    let any = false;

    for (const [col, f] of colField) {
      const raw = row.getCell(col).value;
      const text = cellText(raw);
      if (text) any = true;
      show[f.name] = text;
      if (!text) continue;
      if (f.type === "date") {
        const d = toDate(raw);
        if (d === "bad") errors.push(`${t(f.label)}: ${t("تاريخ غير مفهوم")} (${text})`);
        else data[f.name] = d;
        if (d && d !== "bad") show[f.name] = d;
      } else if (f.type === "number") {
        const n = typeof raw === "number" ? raw : Number(text.replace(/[,\s]/g, "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
        if (isNaN(n)) errors.push(`${t(f.label)}: ${t("رقم غير صحيح")} (${text})`);
        else data[f.name] = n;
      } else if (f.options) {
        const want = norm(text);
        const hit = Object.entries(f.options).find(([k, l]) => norm(k) === want || norm(l) === want || norm(t(l)) === want);
        if (hit) {
          data[f.name] = hit[0];
          show[f.name] = t(hit[1]);
        } else errors.push(`${t(f.label)}: ${t("قيمة غير موجودة في القائمة")} (${text})`);
      } else if (f.dynamic === "company") {
        const id = compByName.get(norm(text));
        if (id) data.company_id = id;
        else errors.push(`${t("الشركة")}: ${t("غير موجودة")} (${text})`);
      } else if (f.dynamic === "group") {
        data.__group = text;
      } else data[f.name] = f.name === "job_title" ? text.replace(/\s*-\s*\d+\s*$/, "") : text;
    }
    if (!any) continue;

    if (!data.company_id) {
      if (defaultCompany) {
        data.company_id = defaultCompany;
        show.company_id = look.companies.find((c) => c.id === defaultCompany)?.name ?? "";
      } else errors.push(t("الشركة مطلوبة"));
    }
    if (typeof data.__group === "string") {
      const g = look.groups.find((x) => norm(x.name) === norm(String(data.__group)) && x.company_id === data.company_id);
      if (g) data.group_id = g.id;
      else errors.push(`${t("المجموعة")}: ${t("غير موجودة في هذه الشركة")} (${data.__group})`);
      delete data.__group;
    }
    let action: PreviewRow["action"] = "insert";
    const key = data[def.key];
    if (key != null && key !== "" && data.company_id) {
      const sig = `${data.company_id}|${norm(String(key))}`;
      if (seen.has(sig)) errors.push(`${t("مكرر في الملف")}: ${key}`);
      seen.add(sig);
      const id = existing.get(sig);
      if (id) {
        action = "update";
        data.id = id;
      }
    }
    // An update only changes the cells that were filled; a new record gets the usual defaults.
    if (action === "insert") {
      for (const [k, v] of Object.entries(def.defaults))
        if (data[k] == null) {
          data[k] = v;
          const f = fields.find((x) => x.name === k);
          if (f?.options) show[k] = t(f.options[v]);
        }
      if (kind === "manpower" && typeof data.job_title === "string" && !/^سائق/.test(data.job_title)) data.job_type = "admin";
      for (const f of fields)
        if (f.required && f.dynamic !== "company" && (data[f.name] == null || data[f.name] === "")) errors.push(`${t(f.label)}: ${t("مطلوب")}`);
    }
    rows.push({ line: r, action, data, show, errors });
    if (rows.length >= 5000) break;
  }
  return { rows, unknownHeaders, missingRequired };
}

export function canImport(ctx: Ctx, kind: ImportKind) {
  const m = KINDS[kind].module;
  return ctx.can(m, "create") || ctx.can(m, "edit");
}
