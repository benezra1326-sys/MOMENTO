import { redirect } from "next/navigation";
import { getViewerSafe } from "@/lib/auth";
import { likedCategoriesOf } from "@/server/tastes";
import { TastePicker } from "@/components/TastePicker";
import { getT, pageTitle } from "@/lib/i18n/server";
import { safePath } from "@/lib/safe-path";

export const generateMetadata = pageTitle("Ce qui te plaît");
export const dynamic = "force-dynamic";

export default async function WelcomeTastesPage({ searchParams }: { searchParams: Promise<{ suite?: string }> }) {
  const { suite: raw } = await searchParams;
  const suite = safePath(raw) ?? "/moi?bienvenue=1";
  const viewer = await getViewerSafe();
  if (!viewer) redirect(`/connexion?suite=${encodeURIComponent(`/bienvenue?suite=${encodeURIComponent(suite)}`)}`);
  const liked = await likedCategoriesOf(viewer);
  const t = await getT();
  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <p className="eyebrow">{t("Bienvenue sur Upclose")}</p>
        <h1 className="font-display mt-1 text-3xl">{t("Qu'est-ce qui te plaît ?")}</h1>
        <p className="mt-2 text-ink-2">{t("Choisis les Moments que tu aimes : ton feed et les dispos ne montreront que ça. Tu pourras changer à tout moment dans ton profil.")}</p>
      </div>
      <TastePicker initial={liked} showAdult={viewer.showAdult} next={suite} />
    </div>
  );
}
