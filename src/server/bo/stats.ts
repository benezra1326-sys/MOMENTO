/**
 * Chiffres du back-office, calculés à partir de la base (jamais de valeurs inventées).
 * L'historique se reconstruit depuis les dates de création : toute l'évolution est disponible
 * depuis le premier compte. Les données de démonstration (isDemo) sont exclues des statistiques.
 *
 * Requêtes séquentielles uniquement : la base de production n'accepte qu'une connexion par fonction.
 */
import { prisma } from "@/lib/db";
import { plans } from "@/lib/premium";
import { categoryLabel } from "@/config/product";

const DAY = 86_400_000;

export type Series = { day: string; value: number }[];

export function dayKey(d: Date): string {
  return d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }); // AAAA-MM-JJ
}

function lastDays(n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(Date.now() - i * DAY)));
  return out;
}

function perDay(dates: Date[], days: string[]): Series {
  const m = new Map<string, number>();
  for (const d of dates) {
    const k = dayKey(d);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return days.map((day) => ({ day, value: m.get(day) ?? 0 }));
}

function pct(a: number, b: number): number | null {
  if (!b) return null;
  return Math.round(((a - b) / b) * 100);
}

function share(a: number, b: number): number {
  return b ? Math.round((a / b) * 100) : 0;
}

function top(values: string[], n = 7): { label: string; value: number }[] {
  const m = new Map<string, number>();
  for (const v of values) {
    const k = (v || "—").trim() || "—";
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
  const head = sorted.slice(0, n).map(([label, value]) => ({ label, value }));
  const rest = sorted.slice(n).reduce((s, [, v]) => s + v, 0);
  return rest ? [...head, { label: "Autres", value: rest }] : head;
}

/** Régression linéaire simple sur les derniers jours, projetée sur `ahead` jours (cumul). */
function forecastCumulative(daily: number[], start: number, ahead: number) {
  const n = daily.length;
  const xs = daily.map((_, i) => i);
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = daily.reduce((s, y) => s + y, 0) / n;
  const num = xs.reduce((s, x, i) => s + (x - mx) * (daily[i] - my), 0);
  const den = xs.reduce((s, x) => s + (x - mx) ** 2, 0) || 1;
  const slope = num / den;
  const sd = Math.sqrt(daily.reduce((s, y, i) => s + (y - (my + slope * (i - mx))) ** 2, 0) / Math.max(1, n - 2));
  const points: { day: string; value: number; low: number; high: number }[] = [];
  let total = start;
  for (let k = 1; k <= ahead; k++) {
    const perDayValue = Math.max(0, my + slope * (n - 1 + k - mx));
    total += perDayValue;
    const spread = sd * Math.sqrt(k);
    points.push({ day: dayKey(new Date(Date.now() + k * DAY)), value: Math.round(total), low: Math.round(Math.max(start, total - 1.64 * spread)), high: Math.round(total + 1.64 * spread) });
  }
  return { points, perDayNow: Math.max(0, my + slope * (n - 1 - mx)) };
}

export type Range = 7 | 30 | 90 | 365;

export async function dashboard(range: Range = 30) {
  const now = new Date();
  const since = new Date(Date.now() - range * DAY);
  const before = new Date(Date.now() - 2 * range * DAY);
  const days = lastDays(range);

  const users = await prisma.user.findMany({
    where: { isDemo: false, status: { not: "DELETED" } },
    select: { id: true, createdAt: true, accessStatus: true, status: true, city: true, birthDate: true, premiumUntil: true, premiumPlan: true, premiumInterval: true, premiumSource: true, photoVerifiedAt: true, instagram: true, invitedById: true, waitlistAppliedAt: true, accessGrantedAt: true, gender: true, bio: true, photoUrl: true, role: true },
  });
  const moments = await prisma.moment.findMany({
    where: { isDemo: false },
    select: { id: true, createdAt: true, startsAt: true, status: true, category: true, city: true, isAdult: true, capacity: true, hostId: true },
  });
  const memberships = await prisma.momentMembership.findMany({
    where: { moment: { isDemo: false }, user: { isDemo: false } },
    select: { createdAt: true, status: true, momentId: true, userId: true, kind: true, respondedAt: true },
  });
  const ratings = await prisma.rating.findMany({ where: { moment: { isDemo: false } }, select: { createdAt: true, stars: true, noShow: true, punctuality: true, ambiance: true, respect: true } });
  const dispos = await prisma.availability.findMany({ where: { isDemo: false }, select: { createdAt: true, endsAt: true, hidden: true, city: true } });
  const sessions = await prisma.session.findMany({ where: { createdAt: { gte: new Date(Date.now() - 90 * DAY) }, user: { isDemo: false } }, select: { userId: true, createdAt: true } });
  const messages = await prisma.momentMessage.findMany({ where: { createdAt: { gte: new Date(Date.now() - 90 * DAY) }, author: { isDemo: false } }, select: { authorId: true, createdAt: true } });
  const invitations = await prisma.invitation.findMany({ select: { createdAt: true, usedAt: true, revokedAt: true } });
  const openReports = await prisma.report.count({ where: { status: "OPEN" } });
  const pendingSelfies = await prisma.photoVerification.count({ where: { status: "PENDING" } });
  const sources = await prisma.auditEvent.findMany({ where: { action: "signup.source" }, select: { note: true, targetId: true } });

  const inRange = (d: Date | null | undefined, from = since, to = now) => !!d && d >= from && d < to;
  const realUsers = users;
  const members = realUsers.filter((u) => u.accessStatus === "MEMBER" && u.status === "ACTIVE");
  const waitlist = realUsers.filter((u) => u.accessStatus === "WAITLIST" && u.waitlistAppliedAt);

  // Activité : connexion, message, demande ou réponse dans la période.
  const activeIds = (from: Date) => {
    const s = new Set<string>();
    for (const x of sessions) if (x.createdAt >= from) s.add(x.userId);
    for (const x of messages) if (x.createdAt >= from) s.add(x.authorId);
    for (const x of memberships) if (x.createdAt >= from || (x.respondedAt && x.respondedAt >= from)) s.add(x.userId);
    for (const x of moments) if (x.createdAt >= from) s.add(x.hostId);
    return s;
  };
  const active7 = activeIds(new Date(Date.now() - 7 * DAY)).size;
  const active30 = activeIds(new Date(Date.now() - 30 * DAY)).size;

  const published = moments.filter((m) => m.status === "PUBLISHED");
  const acceptedByMoment = new Map<string, number>();
  for (const ms of memberships) if (ms.status === "ACCEPTED") acceptedByMoment.set(ms.momentId, (acceptedByMoment.get(ms.momentId) ?? 0) + 1);
  const lived = published.filter((m) => m.startsAt < now && (acceptedByMoment.get(m.id) ?? 0) > 0);
  const upcoming = published.filter((m) => m.startsAt >= now);

  const premium = realUsers.filter((u) => u.premiumUntil && u.premiumUntil > now);
  const paying = premium.filter((u) => u.premiumSource === "stripe");
  const monthly = (u: (typeof premium)[number]) => {
    const p = plans[(u.premiumPlan === "black" ? "black" : "plus") as keyof typeof plans];
    return u.premiumInterval === "year" ? p.year / 12 : p.month;
  };
  const mrrCents = paying.reduce((s, u) => s + monthly(u), 0);
  const mrrAllCents = premium.reduce((s, u) => s + monthly(u), 0);

  const signups = realUsers.filter((u) => inRange(u.createdAt));
  const signupsPrev = realUsers.filter((u) => inRange(u.createdAt, before, since));
  const momentsNew = moments.filter((m) => inRange(m.createdAt));
  const momentsPrev = moments.filter((m) => inRange(m.createdAt, before, since));
  const livedNew = lived.filter((m) => inRange(m.startsAt));
  const livedPrev = lived.filter((m) => inRange(m.startsAt, before, since));
  const joins = memberships.filter((m) => inRange(m.createdAt));
  const joinsPrev = memberships.filter((m) => inRange(m.createdAt, before, since));
  const activeDispos = dispos.filter((d) => !d.hidden && d.endsAt > now);

  // Entonnoir (sur la période) : inscrits → demande d'entrée ou invitation → membres → ont rejoint → ont vécu → abonnés.
  const cohort = signups;
  const cohortIds = new Set(cohort.map((u) => u.id));
  const joinedIds = new Set(memberships.filter((m) => m.status === "ACCEPTED" && cohortIds.has(m.userId)).map((m) => m.userId));
  const livedMomentIds = new Set(lived.map((m) => m.id));
  const livedIds = new Set(memberships.filter((m) => m.status === "ACCEPTED" && cohortIds.has(m.userId) && livedMomentIds.has(m.momentId)).map((m) => m.userId));
  for (const m of lived) if (cohortIds.has(m.hostId)) livedIds.add(m.hostId);
  const funnel = [
    { label: "Comptes créés", value: cohort.length },
    { label: "Demande d'entrée ou invitation", value: cohort.filter((u) => u.waitlistAppliedAt || u.invitedById || u.accessStatus === "MEMBER").length },
    { label: "Membres", value: cohort.filter((u) => u.accessStatus === "MEMBER").length },
    { label: "Ont rejoint un Moment", value: joinedIds.size },
    { label: "Ont vécu un Moment", value: livedIds.size },
    { label: "Abonnés", value: cohort.filter((u) => u.premiumUntil && u.premiumUntil > now).length },
  ];

  // Historique complet (cumul des membres depuis le début), et prévision à 60 jours.
  const allDays: string[] = [];
  const first = realUsers.reduce((d, u) => (u.createdAt < d ? u.createdAt : d), now);
  for (let t = first.getTime(); t <= now.getTime() + 1; t += DAY) allDays.push(dayKey(new Date(t)));
  const dailyAll = perDay(realUsers.map((u) => u.createdAt), allDays);
  let acc = 0;
  const cumulative = dailyAll.map((p) => ({ day: p.day, value: (acc += p.value) }));
  const last30 = perDay(realUsers.map((u) => u.createdAt), lastDays(30)).map((p) => p.value);
  const forecast = forecastCumulative(last30, realUsers.length, 60);

  const ratingStars = ratings.map((r) => r.stars ?? Math.round((r.punctuality + r.ambiance + r.respect) / 3));
  const avgRating = ratingStars.length ? ratingStars.reduce((s, x) => s + x, 0) / ratingStars.length : null;
  const noShowRate = ratings.length ? share(ratings.filter((r) => r.noShow).length, ratings.length) : null;

  // Délai médian entre une demande et la réponse de l'hôte.
  const delays = memberships.filter((m) => m.respondedAt && m.kind === "REQUEST").map((m) => m.respondedAt!.getTime() - m.createdAt.getTime()).sort((a, b) => a - b);
  const medianDelayMin = delays.length ? Math.round(delays[Math.floor(delays.length / 2)] / 60000) : null;

  // Rétention : inscrits il y a 7 à 37 jours, revenus actifs 7 jours (ou plus) après leur inscription.
  const retention = (afterDays: number) => {
    const base = realUsers.filter((u) => u.createdAt < new Date(Date.now() - afterDays * DAY) && u.createdAt > new Date(Date.now() - (afterDays + 30) * DAY));
    if (!base.length) return null;
    const back = base.filter((u) => {
      const from = u.createdAt.getTime() + afterDays * DAY;
      return sessions.some((s) => s.userId === u.id && s.createdAt.getTime() >= from) || messages.some((m) => m.authorId === u.id && m.createdAt.getTime() >= from) || memberships.some((m) => m.userId === u.id && m.createdAt.getTime() >= from);
    });
    return share(back.length, base.length);
  };

  const ages = realUsers.filter((u) => u.birthDate).map((u) => Math.floor((now.getTime() - u.birthDate!.getTime()) / (365.25 * DAY)));
  const ageBuckets = [
    { label: "18-24", value: ages.filter((a) => a < 25).length },
    { label: "25-34", value: ages.filter((a) => a >= 25 && a < 35).length },
    { label: "35-44", value: ages.filter((a) => a >= 35 && a < 45).length },
    { label: "45 et +", value: ages.filter((a) => a >= 45).length },
  ];
  const genderLabel: Record<string, string> = { woman: "Femmes", man: "Hommes", nonbinary: "Non binaires", other: "Autre", undisclosed: "Non précisé" };

  const sourceById = new Map(sources.map((s) => [s.targetId, s.note]));
  const origin = top(realUsers.map((u) => sourceById.get(u.id) ?? (u.invitedById ? "Invitation d'un membre" : "Direct ou inconnu")), 6);

  const weekday = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  const slot = (d: Date) => {
    const local = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Paris" }));
    const h = local.getHours();
    return `${weekday[local.getDay()]} ${h < 12 ? "matin" : h < 18 ? "après-midi" : "soir"}`;
  };

  return {
    range,
    generatedAt: now.toISOString(),
    kpis: {
      members: members.length,
      accounts: realUsers.length,
      newAccounts: signups.length,
      newAccountsDelta: pct(signups.length, signupsPrev.length),
      active7,
      active30,
      momentsCreated: momentsNew.length,
      momentsCreatedDelta: pct(momentsNew.length, momentsPrev.length),
      momentsLived: livedNew.length,
      momentsLivedDelta: pct(livedNew.length, livedPrev.length),
      momentsUpcoming: upcoming.length,
      joins: joins.length,
      joinsDelta: pct(joins.length, joinsPrev.length),
      dispos: activeDispos.length,
      premium: premium.length,
      paying: paying.length,
      mrrCents,
      mrrAllCents,
      waitlist: waitlist.length,
      openReports,
      pendingSelfies,
      avgRating,
      noShowRate,
      medianDelayMin,
      retention7: retention(7),
      retention30: retention(30),
      certified: share(realUsers.filter((u) => u.photoVerifiedAt).length, realUsers.length),
      withInstagram: share(realUsers.filter((u) => u.instagram).length, realUsers.length),
      withBio: share(realUsers.filter((u) => u.photoUrl && u.bio).length, realUsers.length),
      invitationsSent: invitations.length,
      invitationsUsed: share(invitations.filter((i) => i.usedAt).length, invitations.length),
    },
    series: {
      signups: perDay(realUsers.map((u) => u.createdAt), days),
      moments: perDay(moments.map((m) => m.createdAt), days),
      lived: perDay(lived.map((m) => m.startsAt), days),
      joins: perDay(memberships.map((m) => m.createdAt), days),
      active: days.map((day) => {
        const s = new Set<string>();
        for (const x of sessions) if (dayKey(x.createdAt) === day) s.add(x.userId);
        for (const x of messages) if (dayKey(x.createdAt) === day) s.add(x.authorId);
        for (const x of memberships) if (dayKey(x.createdAt) === day) s.add(x.userId);
        return { day, value: s.size };
      }),
    },
    history: cumulative,
    forecast: forecast.points,
    signupsPerDayNow: Math.round(forecast.perDayNow * 10) / 10,
    funnel,
    categories: top(moments.map((m) => categoryLabel(m.category))),
    cities: top(members.map((u) => u.city)),
    slots: top(published.map((m) => slot(m.startsAt)), 6),
    ages: ageBuckets,
    genders: top(realUsers.map((u) => genderLabel[u.gender ?? "undisclosed"] ?? "Non précisé"), 5),
    origin,
    plans: [
      { label: "Upclose+", value: premium.filter((u) => u.premiumPlan !== "black").length },
      { label: "Black", value: premium.filter((u) => u.premiumPlan === "black").length },
    ],
  };
}

export type Dashboard = Awaited<ReturnType<typeof dashboard>>;

/** Alertes prioritaires du tableau de bord, déduites des chiffres. */
export function alerts(d: Dashboard): { level: "red" | "amber" | "green"; text: string; href: string; cta: string }[] {
  const out: { level: "red" | "amber" | "green"; text: string; href: string; cta: string }[] = [];
  if (d.kpis.openReports > 0) out.push({ level: "red", text: `${d.kpis.openReports} signalement${d.kpis.openReports > 1 ? "s" : ""} ouvert${d.kpis.openReports > 1 ? "s" : ""} à traiter.`, href: "/bo/moderation", cta: "Traiter" });
  if (d.kpis.waitlist > 0) out.push({ level: "amber", text: `${d.kpis.waitlist} demande${d.kpis.waitlist > 1 ? "s" : ""} d'entrée en attente.`, href: "/bo/acces", cta: "Voir" });
  if (d.kpis.pendingSelfies > 0) out.push({ level: "amber", text: `${d.kpis.pendingSelfies} selfie${d.kpis.pendingSelfies > 1 ? "s" : ""} de certification à vérifier.`, href: "/bo/moderation", cta: "Vérifier" });
  if (d.kpis.newAccountsDelta !== null && d.kpis.newAccountsDelta >= 20) out.push({ level: "green", text: `Inscriptions en hausse de ${d.kpis.newAccountsDelta} % sur la période.`, href: "/bo/stats", cta: "Analyser" });
  if (d.kpis.newAccountsDelta !== null && d.kpis.newAccountsDelta <= -20) out.push({ level: "amber", text: `Inscriptions en baisse de ${Math.abs(d.kpis.newAccountsDelta)} % sur la période.`, href: "/bo/stats", cta: "Analyser" });
  if (d.kpis.momentsUpcoming === 0) out.push({ level: "amber", text: "Aucun Moment réel à venir : le feed ne montre que du contenu démo.", href: "/bo/moments", cta: "Voir" });
  return out;
}
