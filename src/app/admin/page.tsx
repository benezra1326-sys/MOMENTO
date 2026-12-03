import { notFound, redirect } from "next/navigation";
import { logSecurityEvent } from "@/server/security";
import { getViewerSafe } from "@/lib/auth";
import { listReports } from "@/server/safety";
import { AdminReports } from "@/components/AdminReports";
import { AdminVerifications } from "@/components/AdminVerifications";
import { pendingVerifications } from "@/server/verification";
import { membersToWatch, myInvitations, waitlistQueue } from "@/server/invitations";
import { AdminWaitlist, AdminWatch } from "@/components/AdminWaitlist";
import { MyInvitations } from "@/components/Invitations";
import { PageTitle } from "@/components/States";
import { getT, pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("Modération");
export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const viewer = await getViewerSafe();
  if (!viewer) redirect("/connexion?suite=/admin");
  const t = await getT();
  if (viewer.role !== "ADMIN") {
    // Espace invisible pour les non-administrateurs, et tentative journalisée.
    await logSecurityEvent("admin_denied", { userId: viewer.id, path: "/admin" });
    notFound();
  }
  const { statut } = await searchParams;
  const status = statut === "traites" ? "RESOLVED" : "OPEN";
  const reports = await listReports(viewer, status);
  const verifications = await pendingVerifications(viewer);
  // Requêtes séquentielles : une seule connexion à la base en production.
  const waitlist = await waitlistQueue(viewer);
  const watch = await membersToWatch(viewer);
  const invites = await myInvitations(viewer);
  return (
    <>
      <section className="mb-10 space-y-3">
        <h2 className="font-display text-2xl">{t("Demandes d'entrée")} {waitlist.items.length > 0 && <span className="pill bg-accent/15 align-middle text-sm">{waitlist.items.length}</span>}</h2>
        <p className="text-sm text-muted">{t("Regarde la photo, la vidéo et l'Instagram. On choisit des gens fiables et bienveillants, pas des célébrités.")}</p>
        <AdminWaitlist items={waitlist.items} notApplied={waitlist.notApplied} />
      </section>
      <div className="mb-10"><MyInvitations initial={invites} admin /></div>
      <section className="mb-10 space-y-3">
        <h2 className="font-display text-2xl">{t("Profils à vérifier")} {verifications.length > 0 && <span className="pill bg-accent/15 align-middle text-sm">{verifications.length}</span>}</h2>
        <AdminVerifications items={verifications} />
      </section>
      <section className="mb-10 space-y-3">
        <h2 className="font-display text-2xl">{t("À surveiller")}</h2>
        <p className="text-sm text-muted">{t("Notes basses, absences ou signalements, y compris sur leurs invités : leurs invitations sont gelées automatiquement. Le retrait d'accès reste ta décision.")}</p>
        <AdminWatch items={watch} />
      </section>
      <PageTitle eyebrow={t("Modération")} title={t("Signalements")} />
      <AdminReports reports={reports} status={status} />
    </>
  );
}
