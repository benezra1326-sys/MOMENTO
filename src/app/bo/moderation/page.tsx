import { requireBo } from "@/server/bo/auth";
import { listReports } from "@/server/safety";
import { pendingVerifications } from "@/server/verification";
import { AdminReports } from "@/components/AdminReports";
import { AdminVerifications } from "@/components/AdminVerifications";
import { PageHead, Tabs } from "@/components/bo/Page";

export const metadata = { title: "Modération" };
export const dynamic = "force-dynamic";

export default async function BoModeration({ searchParams }: { searchParams: Promise<{ onglet?: string }> }) {
  const viewer = await requireBo("moderate");
  const tab = (await searchParams).onglet ?? "signalements";
  const open = await listReports(viewer, "OPEN");
  const verifs = await pendingVerifications(viewer);
  const resolved = tab === "traites" ? await listReports(viewer, "RESOLVED") : [];
  return (
    <>
      <PageHead title="Modération" sub="Signalements des membres et selfies de certification (planches privées).">
        <Tabs items={[
          { href: "/bo/moderation", label: `Signalements (${open.length})`, active: tab === "signalements" },
          { href: "/bo/moderation?onglet=selfies", label: `Selfies (${verifs.length})`, active: tab === "selfies" },
          { href: "/bo/moderation?onglet=traites", label: "Traités", active: tab === "traites" },
        ]} />
      </PageHead>
      <div className="rounded-3xl bg-surface p-4 sm:p-5">
        {tab === "selfies" ? <AdminVerifications items={verifs} /> : tab === "traites" ? <AdminReports reports={resolved} status="RESOLVED" /> : <AdminReports reports={open} status="OPEN" />}
      </div>
    </>
  );
}
