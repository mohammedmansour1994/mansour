export type Platform = "talabat" | "keeta" | "other";
export const PLATFORMS: Platform[] = ["talabat", "keeta", "other"];
export const PLATFORM_LABELS: Record<Platform, string> = { talabat: "طلبات", keeta: "كيتا", other: "أخرى" };
export const PLATFORM_COLORS: Record<Platform, string> = { talabat: "#ff5a00", keeta: "#e0b400", other: "#64748b" };

/** Which platform a driver most likely works on: their own account first, then their group's platform. */
export function defaultPlatform(e: { talabat_account?: string | null; keeta_account?: string | null; other_platform_account?: string | null }, groupPlatform?: string | null): Platform {
  if (e.talabat_account?.trim()) return "talabat";
  if (e.keeta_account?.trim()) return "keeta";
  const g = (groupPlatform ?? "").toLowerCase();
  if (/طلبات|talabat/.test(g)) return "talabat";
  if (/كيتا|keeta/.test(g)) return "keeta";
  if (e.other_platform_account?.trim()) return "other";
  return "talabat";
}

/** Month bounds and how far into the month "today" is (1 for a past month). */
export function monthProgress(ym: string, today = new Date()) {
  const [y, m] = ym.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const from = `${ym}-01`;
  const to = `${ym}-${String(days).padStart(2, "0")}`;
  const curYm = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const elapsed = ym < curYm ? days : ym > curYm ? 0 : today.getDate();
  return { y, m, days, from, to, elapsed, factor: elapsed > 0 ? days / elapsed : 0, isCurrent: ym === curYm };
}
