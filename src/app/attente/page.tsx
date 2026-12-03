import { redirect } from "next/navigation";
import { getViewerSafe, isMember } from "@/lib/auth";
import { myWaitlist } from "@/server/invitations";
import { WaitlistView } from "@/components/Waitlist";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("Liste d'attente");
export const dynamic = "force-dynamic";

/** Demande d'entrée : comptes créés sans invitation (lancement sur invitation). */
export default async function WaitlistPage() {
  const viewer = await getViewerSafe();
  if (!viewer) redirect("/connexion?suite=/attente");
  if (isMember(viewer)) redirect("/");
  const state = await myWaitlist(viewer);
  return <WaitlistView initial={state} />;
}
