/** Built-in logo and colour of each company. A logo uploaded in Settings › Branding replaces it. */
const BUILT_IN: Record<string, { logo: string; color: string }> = {
  "5bc101be-b652-4db5-a233-0a37dd270c24": { logo: "/logos/delivery-and-more-mark.svg", color: "#c2410c" },
  "ab2d7007-c648-4102-87d7-8c76a678fe3b": { logo: "/logos/almutlaq-mark.svg", color: "#0f5c56" },
  "93a1a1f5-c664-44a7-ba4f-388ad3b75bdb": { logo: "/logos/speed-mark.svg", color: "#0b6fb8" },
  "ab83798f-8bdc-4a00-a12d-e16e26f1f6b2": { logo: "/logos/makkah-mark.svg", color: "#14603a" },
  "446e74ba-b80d-4896-8c47-34bd69078d31": { logo: "/logos/abshir-mark.svg", color: "#3b2a7a" },
};
export const builtInLogo = (id: string) => BUILT_IN[id]?.logo ?? null;
export const builtInColor = (id: string) => BUILT_IN[id]?.color ?? null;

/** "شركة سبيد لتوصيل الطلبات الاستهلاكية" → ["شركة سبيد", "لتوصيل الطلبات الاستهلاكية"], so the name fits small places. */
export function splitCompanyName(name: string): [string, string] {
  const i = name.indexOf(" لتوصيل ");
  return i > 0 ? [name.slice(0, i), name.slice(i + 1)] : [name, ""];
}
