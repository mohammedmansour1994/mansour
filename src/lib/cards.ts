import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** A company payment card. Its money is in the custody of the holder until it is spent. */
export type PayCard = {
  id: string; name: string; bank: string; last4: string; employee_id: string | null; account_id: string; funded_from: string | null; is_active: boolean;
};

export const getCards = cache(async (): Promise<PayCard[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("payment_cards").select("id, name, bank, last4, employee_id, account_id, funded_from, is_active").order("name").order("last4");
  return data ?? [];
});

export const cardLabel = (c: PayCard) => [c.bank, c.name, c.last4].filter(Boolean).join(" · ");
