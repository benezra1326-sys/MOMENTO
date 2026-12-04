import { notFound } from "next/navigation";
import Link from "next/link";
import { getViewerSafe } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { getPublicProfile } from "@/server/accounts";
import { FollowButton } from "@/components/Follow";
import { followState } from "@/server/follows";
import { ProfileHeader, ProfileMoments } from "@/components/ProfileHeader";
import { SafetyActions } from "@/components/SafetyActions";
import { EmptyState } from "@/components/States";
import { getT } from "@/lib/i18n/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Vérifié avant l'affichage : un profil supprimé ou inconnu répond une vraie erreur 404. */
export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const u = await prisma.user.findUnique({ where: { username: username.toLowerCase() }, select: { status: true, name: true } });
  if (!u || u.status === "DELETED") notFound();
  return { title: `${u.name} · Upclose` };
}

export default async function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await getViewerSafe();
  const t = await getT();
  let p;
  let follow: Awaited<ReturnType<typeof followState>> = null;
  try {
    p = await getPublicProfile(viewer, username);
    follow = await followState(viewer, p.id).catch(() => null);
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  if (p.suspended) return <EmptyState icon="lock" title={t("Compte suspendu")} text={t("Ce profil n'est plus visible.")} action={{ href: "/", label: t("Retour au feed") }} />;
  return (
    <div className="space-y-8">
      <ProfileHeader p={p} pending={!!(p.isSelf && viewer?.verificationPending)}>
        {p.isSelf && <Link href="/moi" className="btn-secondary">{t("Modifier mon profil")}</Link>}
        {follow?.canFollow && <FollowButton username={p.username} initial={follow.following} />}
      </ProfileHeader>
      <ProfileMoments p={p} />
      {viewer && !p.isSelf && (
        <div className="border-t border-border pt-4">
          <SafetyActions username={p.username} blocked={p.viewerBlocked} label={t("ce profil")} />
        </div>
      )}
    </div>
  );
}
