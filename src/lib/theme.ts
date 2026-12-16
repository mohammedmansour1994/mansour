// One brand, one accent per section (same structure everywhere, different hue).
export type ModuleKey = "home" | "finance" | "hr" | "operations" | "fleet" | "documents" | "admin";

export const MODULE_THEME: Record<ModuleKey, { badge: string; text: string; hex: string; soft: string; grad: [string, string, string] }> = {
  home:       { badge: "bg-teal-600",    text: "text-teal-700",    hex: "#0e7c6b", soft: "bg-teal-50", grad: ["#0a2b2a", "#0e7c6b", "#14b8a6"] },
  finance:    { badge: "bg-emerald-600", text: "text-emerald-700", hex: "#059669", soft: "bg-emerald-50", grad: ["#064e3b", "#059669", "#34d399"] },
  hr:         { badge: "bg-indigo-600",  text: "text-indigo-700",  hex: "#4f46e5", soft: "bg-indigo-50", grad: ["#312e81", "#4f46e5", "#818cf8"] },
  operations: { badge: "bg-violet-600",  text: "text-violet-700",  hex: "#7c3aed", soft: "bg-violet-50", grad: ["#4c1d95", "#7c3aed", "#c084fc"] },
  fleet:      { badge: "bg-sky-600",     text: "text-sky-700",     hex: "#0284c7", soft: "bg-sky-50", grad: ["#0c4a6e", "#0284c7", "#38bdf8"] },
  documents:  { badge: "bg-rose-600",    text: "text-rose-700",    hex: "#e11d48", soft: "bg-rose-50", grad: ["#881337", "#e11d48", "#fb7185"] },
  admin:      { badge: "bg-slate-700",   text: "text-slate-700",   hex: "#334155", soft: "bg-slate-100", grad: ["#0f172a", "#334155", "#64748b"] },
};

export const CHART_COLORS = ["#0e7c6b", "#4f46e5", "#0284c7", "#f59e0b", "#e11d48", "#7c3aed", "#64748b", "#14b8a6"];
