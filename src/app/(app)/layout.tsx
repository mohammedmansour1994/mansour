import { getCtx } from "@/lib/auth";
import { Nav } from "@/components/Nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getCtx();
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Nav ctx={ctx} />
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
