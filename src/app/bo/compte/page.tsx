import { prisma } from "@/lib/db";
import { BO_PASSWORD_MIN, BO_ROLES, requireBo } from "@/server/bo/auth";
import { Card } from "@/components/bo/Charts";
import { PageHead, ago } from "@/components/bo/Page";
import { PasswordForm } from "@/components/bo/PasswordForm";
import { EmailForm } from "@/components/bo/ResetForms";

export const metadata = { title: "Mon compte" };
export const dynamic = "force-dynamic";

export default async function BoAccountPage() {
  const v = await requireBo();
  const a = await prisma.boAccount.findUniqueOrThrow({ where: { id: v.bo.accountId } });
  const role = BO_ROLES[v.bo.role];
  return (
    <>
      <PageHead title="Mon compte" sub="Ton accès au back-office." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={a.name}>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Identifiant</dt><dd className="font-mono">{a.username}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Rôle</dt><dd><b>{role.label}</b><span className="block text-right text-[13px] text-muted">{role.help}</span></dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Mot de passe changé</dt><dd>{ago(a.passwordChangedAt)}</dd></div>
          </dl>
          <div className="mt-4"><EmailForm initial={a.email ?? ""} /></div>
          <form action="/api/bo/logout" method="post" className="mt-4"><button className="btn-secondary">Se déconnecter</button></form>
        </Card>
        <Card title="Changer mon mot de passe" sub="Les autres appareils connectés à ton compte sont déconnectés.">
          <PasswordForm min={BO_PASSWORD_MIN} />
        </Card>
      </div>
    </>
  );
}
