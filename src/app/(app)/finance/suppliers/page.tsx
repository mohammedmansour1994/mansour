import { sp1 } from "@/lib/gl";
import { PartyDesk } from "@/components/PartyDesk";

export default async function SuppliersPage({ searchParams }: PageProps<"/finance/suppliers">) {
  const sp = await searchParams;
  return <PartyDesk side="suppliers" ok={sp1(sp, "ok")} error={sp1(sp, "error")} />;
}
