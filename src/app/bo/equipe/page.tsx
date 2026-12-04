import { prisma } from "@/lib/db";
import { BO_ROLES, requireBo } from "@/server/bo/auth";
import { PageHead } from "@/components/bo/Page";
import { TeamBoard } from "@/components/bo/TeamBoard";

export const metadata = { title: "Équipe" };
export const dynamic = "force-dynamic";

export default async function BoTeam() {
  const v = await requireBo("team");
  const accounts = await prisma.boAccount.findMany({ orderBy: [{ disabledAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }] });
  const roles = Object.entries(BO_ROLES).map(([key, r]) => ({ key, label: r.label, help: r.help }));
  return (
    <>
      <PageHead title="Équipe" sub="Crée un accès pour chaque personne de l'équipe : un identifiant, un mot de passe et un rôle. Tout est noté dans le journal." />
      <TeamBoard
        me={v.bo.accountId}
        roles={roles}
        accounts={accounts.map((a) => ({ id: a.id, username: a.username, name: a.name, email: a.email, role: a.role, disabled: !!a.disabledAt, lastLoginAt: a.lastLoginAt?.toISOString() ?? null, createdAt: a.createdAt.toISOString() }))}
      />
    </>
  );
}
