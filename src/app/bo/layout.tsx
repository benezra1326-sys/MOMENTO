import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { BO_ROLES, boViewer } from "@/server/bo/auth";
import { BoNav } from "@/components/bo/BoNav";

export const metadata: Metadata = {
  title: { default: "Back-office", template: "%s · Back-office Upclose" },
  robots: { index: false, follow: false },
  // Icône propre au back-office (logo Upclose + engrenage), pour le distinguer de l'app dans les onglets et sur l'écran d'accueil.
  appleWebApp: { title: "Upclose Admin", statusBarStyle: "black-translucent" },
  applicationName: "Upclose Admin",
};
export const dynamic = "force-dynamic";

export default async function BoLayout({ children }: { children: React.ReactNode }) {
  const viewer = await boViewer();
  if (!viewer) return <main className="min-h-dvh bg-bg text-ink">{children}</main>;
  // Compteurs du menu (séquentiels : une seule connexion à la base).
  const waitlist = await prisma.user.count({ where: { accessStatus: "WAITLIST", waitlistAppliedAt: { not: null }, status: "ACTIVE" } });
  const reports = await prisma.report.count({ where: { status: "OPEN" } });
  const selfies = await prisma.photoVerification.count({ where: { status: "PENDING" } });
  return (
    <div className="min-h-dvh bg-bg text-ink md:grid md:grid-cols-[236px_minmax(0,1fr)]">
      <BoNav name={viewer.name} role={BO_ROLES[viewer.bo.role].label} perms={viewer.bo.perms} counts={{ acces: waitlist, moderation: reports + selfies }} />
      <main className="min-w-0 px-4 pb-16 pt-5 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
