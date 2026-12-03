import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewerSafe } from "@/lib/auth";
import { facebookEnabled } from "@/server/facebook";
import { googleEnabled } from "@/server/google";
import { phoneEnabled } from "@/server/phone";
import { SignupForm, SocialButtons } from "@/components/AuthForms";
import { getT, pageTitle } from "@/lib/i18n/server";
import { safePath } from "@/lib/safe-path";

export const generateMetadata = pageTitle("Créer un compte");
export const dynamic = "force-dynamic";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const suite = safePath((await searchParams).suite) ?? undefined;
  if (await getViewerSafe()) redirect("/");
  const t = await getT();
  return (
    <section className="card mx-auto max-w-xl p-6 sm:p-8">
      <h1 className="font-display text-3xl">{t("Rejoins Upclose")}</h1>
      <p className="mt-1 text-muted">{t("Une idée, des gens, un vrai moment.")}</p>
      <div className="mt-6">
        <SocialButtons next={suite} google={googleEnabled()} facebook={facebookEnabled()} phone={phoneEnabled()} />
        <SignupForm next={suite} />
      </div>
      <p className="mt-6 text-center text-sm text-muted">
        {t("Déjà inscrit ?")} <Link href="/connexion" className="font-semibold text-accent underline-offset-2 hover:underline">{t("Connecte-toi")}</Link>
      </p>
      <p className="mt-3 text-center text-xs text-muted">
        <Link href="/confidentialite" className="underline-offset-2 hover:underline">{t("Confidentialité")}</Link>
        {" · "}
        <Link href="/cgu" className="underline-offset-2 hover:underline">{t("Conditions d'utilisation")}</Link>
      </p>
    </section>
  );
}
