import Link from "next/link";
import { getT, pageTitle } from "@/lib/i18n/server";
import { invitationPreview } from "@/server/invitations";
import { Logo } from "@/components/Logo";

export const generateMetadata = pageTitle("Invitation");
export const dynamic = "force-dynamic";

/** Lien d'invitation personnel, ouvert avant l'inscription. */
export default async function InvitationPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ erreur?: string }> }) {
  const { code } = await params;
  const { erreur } = await searchParams;
  const t = await getT();
  const inv = await invitationPreview(code).catch(() => null);
  if (!inv || inv.used || erreur) {
    return (
      <section className="card mx-auto max-w-md space-y-4 p-6 text-center sm:p-8">
        <h1 className="font-display text-3xl">{t("Invitation déjà utilisée")}</h1>
        <p className="text-muted">{t("Ce lien n'est plus valable. Demande un nouveau lien à la personne qui t'a invité(e), ou rejoins la liste d'attente.")}</p>
        <Link href="/inscription" className="btn-primary w-full">{t("Rejoindre la liste d'attente")}</Link>
      </section>
    );
  }
  return (
    <section className="card mx-auto max-w-md space-y-5 p-6 text-center sm:p-8">
      <div className="flex justify-center"><Logo height={30} /></div>
      {inv.inviter.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={inv.inviter.photoUrl} alt="" className="mx-auto h-24 w-24 rounded-full object-cover ring-2 ring-accent/40" />
      )}
      <h1 className="font-display text-3xl">{t("{name} t'invite sur Upclose", { name: inv.inviter.name })}</h1>
      <p className="text-ink-2">{t("Upclose s'ouvre sur invitation, pour garder la confiance. Une idée, des gens, un vrai moment : ce soir, ce week-end, près de chez toi.")}</p>
      <a href={`/api/invitation/${inv.code}`} className="btn-primary w-full !min-h-12">{t("J'accepte l'invitation")}</a>
      <p className="text-xs text-muted">{t("Le lien ne sert qu'une fois. Tu vérifieras ton profil avec une courte vidéo avant ton premier Moment.")}</p>
      <p className="text-sm text-muted">{t("Déjà inscrit(e) ?")} <Link href={`/connexion?suite=${encodeURIComponent(`/invitation/${inv.code}`)}`} className="font-semibold text-accent">{t("Connecte-toi")}</Link></p>
    </section>
  );
}
