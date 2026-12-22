import { sp1 } from "@/lib/gl";
import { PartyDesk } from "@/components/PartyDesk";

export default async function CustomersPage({ searchParams }: PageProps<"/finance/customers">) {
  const sp = await searchParams;
  return <PartyDesk side="customers" ok={sp1(sp, "ok")} error={sp1(sp, "error")} />;
}
