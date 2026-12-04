import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireBo } from "@/server/bo/auth";
import { Card } from "@/components/bo/Charts";
import { ago, dateFr, PageHead, Pill } from "@/components/bo/Page";
import { accessPill, planPill } from "@/components/bo/Pills";
import { ActionButton } from "@/components/bo/ActionButton";
import { NoteForm } from "@/components/bo/NoteForm";

export const metadata = { title: "Fiche membre" };
export const dynamic = "force-dynamic";

const ACTION_LABEL: Record<string, string> = {
  "bo.member.suspend": "Suspendu", "bo.member.reactivate": "Réactivé", "bo.member.ban": "Banni", "bo.member.grant": "Accès donné", "bo.member.revoke": "Accès retiré", "bo.member.gift": "Abonnement offert", "bo.member.note": "Note interne",
  "access.grant": "Demande d'entrée acceptée", "access.decline": "Demande d'entrée refusée", "access.revoke": "Accès retiré", "signup.source": "Source d'inscription", "bo.login": "Entrée dans le back-office", "bo.login_failed": "Code back-office faux", "bo.export": "Export",
};

export default async function BoMember({ params }: { params: Promise<{ id: string }> }) {
  await requireBo("members");
  const { id } = await params;
  const u = await prisma.user.findUnique({
    where: { id },
    include: {
      invitedBy: { select: { id: true, name: true, username: true } },
      invitees: { select: { id: true, name: true, username: true, status: true }, take: 20 },
      verifications: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, createdAt: true, gesture: true, photoUrl: true } },
      _count: { select: { hostedMoments: true, memberships: true, ratingsGot: true, invitesMade: true, blocksGot: true } },
    },
  });
  if (!u || u.status === "DELETED") notFound();
  const ratings = await prisma.rating.findMany({ where: { rateeId: id }, select: { stars: true, punctuality: true, ambiance: true, respect: true, noShow: true, comment: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 });
  const reports = await prisma.report.findMany({ where: { targetUserId: id }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, reason: true, details: true, status: true, createdAt: true } });
  const events = await prisma.auditEvent.findMany({ where: { targetId: id, NOT: { targetType: { startsWith: "rl:" } }, action: { not: { startsWith: "bo.totp" } } }, orderBy: { createdAt: "desc" }, take: 30 });
  const moments = await prisma.moment.findMany({ where: { OR: [{ hostId: id }, { memberships: { some: { userId: id, status: "ACCEPTED" } } }] }, orderBy: { startsAt: "desc" }, take: 12, select: { id: true, title: true, startsAt: true, status: true, hostId: true } });
  const stars = ratings.map((r) => r.stars ?? (r.punctuality + r.ambiance + r.respect) / 3);
  const avg = stars.length ? (stars.reduce((s, x) => s + x, 0) / stars.length).toFixed(1).replace(".", ",") : "—";
  const age = u.birthDate ? Math.floor((Date.now() - u.birthDate.getTime()) / (365.25 * 86_400_000)) : null;
  const url = `/api/bo/membres/${u.id}`;
  const notes = events.filter((e) => e.action === "bo.member.note");
  const timeline = [
    ...events.filter((e) => e.action !== "bo.member.note").map((e) => ({ at: e.createdAt, text: `${ACTION_LABEL[e.action] ?? e.action}${e.note ? ` : ${e.note}` : ""}` })),
    ...moments.map((m) => ({ at: m.startsAt, text: `${m.hostId === id ? "Organise" : "Participe à"} « ${m.title} »${m.status === "CANCELLED" ? " (annulé)" : ""}` })),
    { at: u.createdAt, text: u.invitedBy ? `Compte créé, invité par @${u.invitedBy.username}` : "Compte créé" },
    ...(u.photoVerifiedAt ? [{ at: u.photoVerifiedAt, text: "Selfie certifié" }] : []),
    ...(u.accessGrantedAt ? [{ at: u.accessGrantedAt, text: "Devient membre" }] : []),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 25);
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-3 border-b border-border py-2 text-sm last:border-0"><span className="text-muted">{label}</span><span className="text-right font-semibold">{value}</span></div>
  );
  return (
    <>
      <Link href="/bo/membres" className="text-sm text-accent">← Membres</Link>
      <PageHead title={u.name} sub={<>@{u.username}{u.city ? ` · ${u.city}` : ""}{age ? ` · ${age} ans` : ""}{u.isDemo ? " · profil démo" : ""}</>}>
        <div className="flex flex-wrap gap-1.5">{accessPill(u)}{planPill(u)}{u.photoVerifiedAt ? <Pill tone="ok">Selfie certifié</Pill> : <Pill tone="warn">Non certifié</Pill>}{u.role === "ADMIN" && <Pill tone="violet">Admin</Pill>}</div>
      </PageHead>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Profil">
          <div className="mb-3 flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {u.photoUrl && <img src={u.photoUrl} alt="" className="h-24 w-24 rounded-2xl object-cover" />}
            <p className="text-sm text-ink-2">{u.bio || <span className="text-muted">Pas de bio.</span>}</p>
          </div>
          {row("Réseaux", u.instagram ? <a href={`https://instagram.com/${encodeURIComponent(u.instagram)}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[linear-gradient(45deg,#f09433,#dc2743_55%,#bc1888)] px-3 py-1 text-xs font-bold text-white">Instagram @{u.instagram} ↗</a> : <span className="text-muted">aucun</span>)}
          {row("E-mail", u.email ?? "—")}
          {row("Téléphone", u.phone ?? "—")}
          {row("Connexion", [u.googleId && "Google", u.facebookId && "Facebook", u.appleId && "Apple", u.passwordHash && "Mot de passe", u.phone && "SMS"].filter(Boolean).join(", ") || "—")}
          {row("Inscrit le", dateFr(u.createdAt, true))}
          {row("Parrain", u.invitedBy ? <Link className="text-accent" href={`/bo/membres/${u.invitedBy.id}`}>@{u.invitedBy.username}</Link> : "—")}
          {row("Invités", u.invitees.length ? <span className="flex flex-wrap justify-end gap-1">{u.invitees.map((i) => <Link key={i.id} href={`/bo/membres/${i.id}`} className={i.status === "SUSPENDED" ? "text-danger" : "text-accent"}>@{i.username}</Link>)}</span> : "0")}
          {u.waitlistAppliedAt && row("Demande d'entrée", `${dateFr(u.waitlistAppliedAt)}${u.waitlistSponsor ? ` · connaît @${u.waitlistSponsor}` : ""}`)}
          {u.waitlistNote && <p className="mt-2 rounded-xl bg-surface-2 p-3 text-sm text-ink-2">« {u.waitlistNote} »</p>}
        </Card>
        <Card title="Confiance et activité">
          {row("Note moyenne", `${avg} / 5 (${ratings.length} note${ratings.length > 1 ? "s" : ""})`)}
          {row("Absences signalées", ratings.filter((r) => r.noShow).length)}
          {row("Moments organisés", u._count.hostedMoments)}
          {row("Participations", u._count.memberships)}
          {row("Invitations créées", u._count.invitesMade)}
          {row("Bloqué par", `${u._count.blocksGot} membre${u._count.blocksGot > 1 ? "s" : ""}`)}
          {row("Signalements reçus", reports.length)}
          {row("Offre", u.premiumUntil && u.premiumUntil > new Date() ? `${u.premiumPlan === "black" ? "Black" : "Upclose+"} jusqu'au ${dateFr(u.premiumUntil)} (${u.premiumSource ?? "?"})` : "Gratuite")}
          {u.verifications[0] && (
            <div className="mt-3">
              <div className="mb-1 text-sm font-semibold">Selfie de certification · {u.verifications[0].status === "APPROVED" ? "validé" : u.verifications[0].status === "PENDING" ? "à vérifier" : "refusé"}</div>
              <div className="grid grid-cols-2 gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={u.verifications[0].photoUrl} alt="Photo de profil au moment de la demande" className="aspect-[3/4] w-full rounded-xl object-cover" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/admin/verifications/${u.verifications[0].id}/planche`} alt="Selfie pris en direct" className="aspect-[3/4] w-full rounded-xl bg-surface-2 object-cover" />
              </div>
              <p className="mt-1 text-xs text-muted">Geste demandé : {u.verifications[0].gesture}. Visible seulement ici.</p>
            </div>
          )}
        </Card>
        <Card title="Actions" sub="Chaque action demande une raison et reste dans le journal">
          {u.role === "ADMIN" ? (
            <p className="text-sm text-muted">Compte administrateur : pas d&apos;action possible ici.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {u.accessStatus !== "MEMBER" && <ActionButton url={url} body={{ action: "grant" }} label="Donner l'accès" tone="primary" done="Accès donné" />}
              {u.accessStatus === "MEMBER" && <ActionButton url={url} body={{ action: "revoke" }} label="Retirer l'accès" ask="Pourquoi ?" done="Accès retiré" />}
              {u.status === "SUSPENDED" ? <ActionButton url={url} body={{ action: "reactivate" }} label="Réactiver" tone="primary" done="Réactivé" /> : <ActionButton url={url} body={{ action: "suspend" }} label="Suspendre" ask="Pourquoi le suspendre ?" done="Suspendu" />}
              <ActionButton url={url} body={{ action: "gift", plan: "plus", days: 30 }} label="Offrir Upclose+ 1 mois" ask="Pourquoi ? (facultatif)" done="Offert" />
              <ActionButton url={url} body={{ action: "gift", plan: "black", days: 30 }} label="Offrir Black 1 mois" ask="Pourquoi ? (facultatif)" done="Offert" />
              <ActionButton url={url} body={{ action: "ban" }} label="Bannir" tone="danger" ask="Pourquoi le bannir ? Ses Moments à venir seront annulés." done="Banni" />
            </div>
          )}
          <h3 className="mb-1 mt-5 font-display text-base font-bold">Notes internes</h3>
          <p className="mb-2 text-[13px] text-muted">Visibles par l&apos;équipe et l&apos;IA seulement.</p>
          {notes.map((n) => <p key={n.id} className="mb-2 rounded-xl bg-surface-2 p-2.5 text-sm"><span className="text-muted">{dateFr(n.createdAt)} · </span>{n.note}</p>)}
          <NoteForm url={url} />
        </Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Historique">
          <ol className="ml-1.5 border-l-2 border-border pl-4">
            {timeline.map((t, i) => (
              <li key={i} className="relative py-1.5 text-sm before:absolute before:-left-[23px] before:top-3 before:h-2.5 before:w-2.5 before:rounded-full before:bg-accent">
                <span className="mr-2 text-muted">{ago(t.at)}</span>{t.text}
              </li>
            ))}
          </ol>
        </Card>
        <Card title="Signalements et avis">
          {reports.length === 0 && ratings.filter((r) => r.comment).length === 0 && <p className="text-sm text-muted">Aucun signalement ni commentaire.</p>}
          {reports.map((r) => (
            <div key={r.id} className="border-b border-border py-2 text-sm last:border-0"><Pill tone={r.status === "OPEN" ? "bad" : "muted"}>{r.status === "OPEN" ? "Ouvert" : "Traité"}</Pill> <b>{r.reason}</b> <span className="text-muted">· {dateFr(r.createdAt)}</span>{r.details && <p className="mt-1 text-ink-2">{r.details}</p>}</div>
          ))}
          {ratings.filter((r) => r.comment).slice(0, 8).map((r, i) => (
            <p key={i} className="border-b border-border py-2 text-sm text-ink-2 last:border-0">« {r.comment} » <span className="text-muted">· {dateFr(r.createdAt)}</span></p>
          ))}
        </Card>
      </div>
    </>
  );
}
