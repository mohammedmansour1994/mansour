import { redirect } from "next/navigation";

/** Entries are no longer typed by hand: invoices and payments record them. Old links land on the journal. */
export default function NewJournal() {
  redirect("/finance/journal");
}
