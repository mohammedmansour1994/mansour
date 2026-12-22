export const ASSET_METHODS: Record<string, string> = { straight: "قسط ثابت (نفس المبلغ كل شهر)", declining: "قسط متناقص (أكبر في البداية)" };
export const ASSET_STATUS: Record<string, { label: string; tone: "green" | "slate" | "red" }> = {
  active: { label: "شغال", tone: "green" },
  disposed: { label: "مباع أو مستبعد", tone: "slate" },
  cancelled: { label: "ملغى", tone: "red" },
};

export type Asset = {
  id: string; serial: string; name: string; account_id: string; purchase_date: string; cost: number; salvage: number; life_months: number; method: string;
  prior: number; start_month: string; vehicle_id: string | null; cost_center_id: string | null; party_id: string | null; entry_id: string | null; status: string;
  disposed_on: string | null; disposal_amount: number | null; disposal_entry_id: string | null; notes: string | null;
};
export type AssetState = { id: string; done: number; book_value: number; last_month: string | null; next_month: string; next_amount: number };
