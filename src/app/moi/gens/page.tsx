import { redirect } from "next/navigation";
import { getViewerSafe } from "@/lib/auth";
import { myPeople } from "@/server/follows";
import { MyPeopleManager } from "@/components/MyPeople";
import { PageTitle } from "@/components/States";
import { BackButton } from "@/components/BackButton";
import { getT, pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("Mes gens");
export const dynamic = "force-dynamic";

export default async function MyPeoplePage() {
  const viewer = await getViewerSafe();
  if (!viewer) redirect(`/connexion?suite=${encodeURIComponent("/moi/gens")}`);
  const t = await getT();
  const data = await myPeople(viewer);
  return (
    <>
      <BackButton />
      <PageTitle eyebrow={t("Moi")} title={t("Mes gens")} />
      <MyPeopleManager initial={data} />
    </>
  );
}
