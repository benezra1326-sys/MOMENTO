import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewerSafe } from "@/lib/auth";
import { facebookEnabled } from "@/server/facebook";
import { googleEnabled } from "@/server/google";
import { phoneEnabled } from "@/server/phone";
import { SignupForm, SocialButtons } from "@/components/AuthForms";
import { getT, pageTitle } from "@/lib/i18n/server";
import { safePath } from "@/lib/safe-path";
import { cookies } from "next/headers";
import { INVITE_COOKIE } from "@/lib/invite-cookie";

export const generateMetadata = pageTitle("Demander une invitation");
export const dynamic = "force-dynamic";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ suite?: string; code?: string }> }) {
  const sp = await searchParams;
  const suite = safePath(sp.suite) ?? undefined;
  const invite = (sp.code ?? (await cookies()).get(INVITE_COOKIE)?.value ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 16) || null;
  if (await getViewerSafe()) redirect("/");
  const t = await getT();
  return (
    <section className="card mx-auto max-w-xl p-6 sm:p-8">
      <h1 className="font-display text-3xl">{invite ? t("Rejoins Upclose") : t("Demande ton invitation")}</h1>
      <p className="mt-1 text-muted">{t("Une idée, des gens, un vrai moment.")}</p>
      <p className="mt-3 rounded-2xl border border-border bg-surface/60 px-4 py-3 text-sm text-ink-2">
        {invite ? t("Tu es invité(e) : ton compte sera ouvert tout de suite.") : t("Upclose s'ouvre sur invitation, pour garder la confiance. Tu as un code ? Entre-le plus bas. Sinon, envoie ta demande : on regarde chaque profil à la main.")}
      </p>
      <div className="mt-6">
        <SocialButtons next={suite} google={googleEnabled()} facebook={facebookEnabled()} phone={phoneEnabled()} />
        <SignupForm next={suite} invite={invite} />
      </div>
      <p className="mt-6 text-center text-sm text-muted">
        {t("Déjà inscrit(e) ?")} <Link href="/connexion" className="font-semibold text-accent underline-offset-2 hover:underline">{t("Connecte-toi")}</Link>
      </p>
      <p className="mt-3 text-center text-xs text-muted">
        <Link href="/confidentialite" className="underline-offset-2 hover:underline">{t("Confidentialité")}</Link>
        {" · "}
        <Link href="/cgu" className="underline-offset-2 hover:underline">{t("Conditions d'utilisation")}</Link>
      </p>
    </section>
  );
}
