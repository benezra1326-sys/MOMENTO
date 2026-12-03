import { getLocale, getT, pageTitle } from "@/lib/i18n/server";
import { termsDoc } from "@/lib/legal-content";
import { LegalPage } from "@/components/LegalPage";

export const generateMetadata = pageTitle("Conditions d'utilisation");

/** Conditions d'utilisation et règles de la communauté (page publique). */
export default async function TermsPage() {
  const [locale, t] = await Promise.all([getLocale(), getT()]);
  return (
    <LegalPage
      doc={termsDoc(locale)}
      locale={locale}
      links={[
        { href: "/confidentialite", label: t("Confidentialité") },
        { href: "/", label: t("Accueil") },
      ]}
    />
  );
}
