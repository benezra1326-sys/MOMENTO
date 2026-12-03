import { getLocale, getT, pageTitle } from "@/lib/i18n/server";
import { privacyDoc } from "@/lib/legal-content";
import { LegalPage } from "@/components/LegalPage";

export const generateMetadata = pageTitle("Confidentialité");

/** Page publique exigée par Google, Facebook, Apple et le RGPD : données collectées, durée, droits et suppression. */
export default async function PrivacyPage() {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <LegalPage
      doc={privacyDoc(locale)}
      locale={locale}
      links={[
        { href: "/cgu", label: t("Conditions d'utilisation") },
        { href: "/", label: t("Accueil") },
      ]}
    />
  );
}
