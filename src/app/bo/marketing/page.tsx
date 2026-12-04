import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { instagram } from "@/server/bo/instagram";
import { Bars, Card, Kpi, LineChart, shortDay } from "@/components/bo/Charts";
import { Empty, PageHead, dateFr } from "@/components/bo/Page";
import { LinkBuilder } from "@/components/bo/LinkBuilder";

export const metadata = { title: "Marketing et réseaux" };
export const dynamic = "force-dynamic";

const n = (v: number) => v.toLocaleString("fr-FR");

export default async function BoMarketing() {
  await requireBo("stats");
  const ig = await instagram();
  const since = new Date(Date.now() - 90 * 86_400_000);
  const sources = await prisma.auditEvent.findMany({ where: { action: "signup.source", createdAt: { gte: since } }, select: { note: true, targetId: true, createdAt: true } });
  const users = await prisma.user.findMany({ where: { id: { in: sources.map((s) => s.targetId) } }, select: { id: true, accessStatus: true, premiumUntil: true } });
  const byId = new Map(users.map((u) => [u.id, u]));
  const now = new Date();
  const campaigns = [...new Set(sources.map((s) => s.note))].map((label) => {
    const rows = sources.filter((s) => s.note === label);
    return {
      label,
      signups: rows.length,
      members: rows.filter((r) => byId.get(r.targetId)?.accessStatus === "MEMBER").length,
      paying: rows.filter((r) => { const u = byId.get(r.targetId); return u?.premiumUntil && u.premiumUntil > now; }).length,
      last: rows.reduce((d, r) => (r.createdAt > d ? r.createdAt : d), new Date(0)),
    };
  }).sort((a, b) => b.signups - a.signups);
  const invited = await prisma.user.count({ where: { invitedById: { not: null }, isDemo: false, createdAt: { gte: since } } });
  const base = (process.env.APP_URL || "https://upclose.world").replace(/\/$/, "");
  const posts = ig.connected ? ig.posts : [];
  const engagement = ig.connected && ig.followers && posts.length ? (posts.slice(0, 12).reduce((s, p) => s + p.likes + p.comments, 0) / Math.min(12, posts.length) / ig.followers) * 100 : null;
  return (
    <>
      <PageHead title="Marketing et réseaux" sub="L'effet des posts et des pubs, jusqu'aux inscriptions qu'ils apportent." />
      <div className="mb-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Kpi label="Abonnés Instagram" value={ig.connected && ig.followers != null ? n(ig.followers) : "—"} hint={ig.connected ? (ig.username ? `@${ig.username}` : "") : "non connecté"} />
        <Kpi label="Engagement moyen" value={engagement == null ? "—" : `${engagement.toFixed(1).replace(".", ",")} %`} hint="likes + commentaires / abonnés" />
        <Kpi label="Inscriptions via un lien suivi (90 j)" value={n(sources.length)} />
        <Kpi label="Inscriptions par parrainage (90 j)" value={n(invited)} />
      </div>
      <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card title="Inscriptions par campagne" sub="Chaque lien suivi (bio, post, pub) et ce qu'il rapporte vraiment">
          {campaigns.length === 0 ? <Empty>Aucune inscription par lien suivi pour l&apos;instant. Crée un lien ci-dessous et mets-le dans ta bio ou tes pubs.</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-left text-[13px] text-muted"><tr className="border-b border-border"><th className="py-2 font-medium">Source</th><th className="px-2 font-medium">Comptes</th><th className="px-2 font-medium">Devenus membres</th><th className="px-2 font-medium">Abonnés</th><th className="px-2 font-medium">Dernière</th></tr></thead>
                <tbody>{campaigns.map((c) => <tr key={c.label} className="border-b border-border last:border-0"><td className="py-2 font-semibold">{c.label}</td><td className="px-2 tabular-nums">{c.signups}</td><td className="px-2 tabular-nums">{c.members}</td><td className="px-2 tabular-nums">{c.paying}</td><td className="whitespace-nowrap px-2 text-muted">{dateFr(c.last)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Créer un lien suivi" sub="À mettre en bio, dans un post ou une pub : les inscriptions venues de ce lien s'affichent à gauche">
          <LinkBuilder base={base} />
        </Card>
      </div>
      {ig.connected ? (
        <>
          {ig.error && <p className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">Instagram ne répond pas : {ig.error}. Le jeton a peut-être expiré (il dure 60 jours).</p>}
          <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <Card title="Abonnés Instagram" sub="Relevé chaque jour où le back-office est ouvert">
              {ig.history.length > 1 ? <LineChart labels={ig.history.map((h) => shortDay(h.day))} lines={[{ values: ig.history.map((h) => h.value), color: "#dc2743", label: "Abonnés", area: true }]} /> : <Empty>La courbe apparaîtra dès le deuxième jour de relevé.</Empty>}
            </Card>
            <Card title="Meilleurs posts" sub="Likes + commentaires, sur les 30 derniers posts">
              <Bars rows={[...posts].sort((a, b) => b.likes + b.comments - (a.likes + a.comments)).slice(0, 6).map((p) => ({ label: p.caption.split("\n")[0].slice(0, 40) || dateFr(p.timestamp), value: p.likes + p.comments }))} color="#dc2743" />
            </Card>
          </div>
          <Card title="Derniers posts">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {posts.slice(0, 12).map((p) => (
                <a key={p.id} href={p.permalink} target="_blank" rel="noopener noreferrer" className="block rounded-2xl bg-surface-2 p-2 text-[13px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.image && <img src={p.image} alt="" className="mb-1.5 aspect-square w-full rounded-xl object-cover" />}
                  <div className="font-semibold">{n(p.likes)} likes · {n(p.comments)} comm.</div>
                  <div className="text-muted">{dateFr(p.timestamp)}</div>
                </a>
              ))}
            </div>
          </Card>
        </>
      ) : (
        <Card title="Connecter le compte Instagram d'Upclose" sub="Gratuit. Une fois fait, abonnés, posts, likes et commentaires arrivent ici automatiquement.">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-ink-2">
            <li>Crée le compte Instagram d&apos;Upclose, puis passe-le en <b>compte professionnel</b> : Instagram › Paramètres › Type de compte et outils › Passer à un compte professionnel.</li>
            <li>Relie-le à une <b>page Facebook Upclose</b> (Instagram › Paramètres › Centre de comptes). Meta l&apos;exige pour donner les statistiques.</li>
            <li>Dis-moi « Instagram est prêt » dans le fil : je prépare l&apos;accès dans ton app Meta (celle de la connexion Facebook) et je te donne les 2 clics à faire pour l&apos;autoriser.</li>
          </ol>
          <p className="mt-3 text-[13px] text-muted">En attendant, les liens suivis ci-dessus fonctionnent déjà : chaque inscription venue d&apos;un post ou d&apos;une pub est comptée.</p>
        </Card>
      )}
    </>
  );
}
