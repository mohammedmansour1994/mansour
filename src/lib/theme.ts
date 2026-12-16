// One brand (midnight indigo + gold), one accent per section (same structure everywhere, different hue).
export type ModuleKey = "home" | "finance" | "hr" | "operations" | "fleet" | "documents" | "admin";

export const MODULE_THEME: Record<ModuleKey, { badge: string; text: string; hex: string; soft: string; grad: [string, string, string] }> = {
  home:       { badge: "bg-indigo-600",  text: "text-indigo-700",  hex: "#4f46e5", soft: "bg-indigo-50",  grad: ["#0d1033", "#3730a3", "#6366f1"] },
  finance:    { badge: "bg-emerald-600", text: "text-emerald-700", hex: "#059669", soft: "bg-emerald-50", grad: ["#053b2f", "#059669", "#34d399"] },
  hr:         { badge: "bg-fuchsia-600", text: "text-fuchsia-700", hex: "#c026d3", soft: "bg-fuchsia-50", grad: ["#4a0d52", "#c026d3", "#f0abfc"] },
  operations: { badge: "bg-orange-600",  text: "text-orange-700",  hex: "#ea580c", soft: "bg-orange-50",  grad: ["#6b2309", "#ea580c", "#fdba74"] },
  fleet:      { badge: "bg-teal-600",    text: "text-teal-700",    hex: "#0d9488", soft: "bg-teal-50",    grad: ["#08403c", "#0d9488", "#5eead4"] },
  documents:  { badge: "bg-rose-600",    text: "text-rose-700",    hex: "#e11d48", soft: "bg-rose-50",    grad: ["#6b0f2a", "#e11d48", "#fb7185"] },
  admin:      { badge: "bg-amber-600",   text: "text-amber-700",   hex: "#d97706", soft: "bg-amber-50",   grad: ["#3b2304", "#b45309", "#fcd34d"] },
};

export const CHART_COLORS = ["#4f46e5", "#059669", "#0d9488", "#f5b83d", "#e11d48", "#c026d3", "#ea580c", "#64748b"];
