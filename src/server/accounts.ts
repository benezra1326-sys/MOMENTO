import { recordSignupSource } from "@/server/bo/attribution";
import { tierOf } from "@/lib/premium";
import { redeemInvitation } from "./invitations";
import { ageOn, onProfilePhotoChanged } from "./verification";
import { endBillingForDeletedAccount } from "./billing";
import { z } from "zod";
import { ratedMoments, reputations } from "./ratings";
import { FEATURED_DEMO } from "./demo-data";
import { prisma } from "@/lib/db";
import { AppError, isUniqueViolation } from "@/lib/errors";
import { defaultGrammar } from "@/lib/i18n/accord";
import { createSession, destroySession, isMember, requireActive, type Viewer } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { loginSchema, profileSchema, signupSchema } from "@/lib/validation";
import { isDemoMode } from "@/lib/env";
import { isBlockedBetween } from "./safety";
import { attendedMoments, hostedMoments } from "./moments";
import { notifyMany } from "./notifications";
import { deleteStoredFile, deleteUserMedia, foreignMedia } from "./storage";
import { sendVerificationEmail } from "./auth-tokens";
import { assertUnderLimit, clientIp, limitByIp, logSecurityEvent, recordFailure } from "./security";

export async function signup(raw: unknown) {
  const input = signupSchema.parse(raw);
  await limitByIp("signup");
  const clash = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { username: input.username }] },
    select: { email: true, username: true },
  });
  if (clash) {
    const details: Record<string, string> = {};
    if (clash.email === input.email) details.email = "Un compte existe déjà avec cet email.";
    if (clash.username === input.username) details.username = "Ce pseudo est déjà pris.";
    throw new AppError("CONFLICT", "Compte déjà existant.", details);
  }
  let user;
  try {
    user = await prisma.user.create({
      data: {
        email: input.email,
        username: input.username,
        name: input.name,
        city: input.city,
        passwordHash: await hashPassword(input.password),
        ...(input.gender ? { gender: input.gender, genderLabel: input.gender === "other" ? input.genderLabel || null : null, grammar: defaultGrammar(input.gender) } : {}),
      },
    });
  } catch (e) {
    // Deux inscriptions simultanées : l'unicité en base tranche, on renvoie une erreur lisible.
    if (isUniqueViolation(e)) throw new AppError("CONFLICT", "Cet e-mail ou ce pseudo vient d'être pris. Réessaie.");
    throw e;
  }
  await recordSignupSource(user.id);
  // Invitation saisie à l'inscription (ou venue du lien) : la personne entre directement.
  const inviteCode = (raw as { inviteCode?: unknown } | null)?.inviteCode;
  const invited = inviteCode ? await redeemInvitation(user.id, inviteCode).catch(() => ({ ok: false })) : { ok: false };
  const session = await createSession(user.id);
  // L'envoi ne doit jamais bloquer l'inscription.
  const verification = await sendVerificationEmail(user.id).catch(() => ({ sent: false }));
  return { id: user.id, username: user.username, verificationSent: verification.sent, invited: invited.ok, ...session };
}

export async function login(raw: unknown) {
  const input = loginSchema.parse(raw);
  // Anti force brute : par adresse IP et par compte visé, seuls les échecs sont comptés.
  const ipKey = `ip:${await clientIp()}`;
  const accountKey = `email:${input.email}`;
  await assertUnderLimit("login-ip", ipKey);
  await assertUnderLimit("login-account", accountKey);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const valid = user && user.status !== "DELETED" && (await verifyPassword(input.password, user.passwordHash));
  if (!user || !valid) {
    await recordFailure("login-ip", ipKey);
    await recordFailure("login-account", accountKey);
    await logSecurityEvent("login_failed", { account: user ? user.id : "inconnu" });
    throw new AppError("UNAUTHENTICATED", "Email ou mot de passe incorrect.");
  }
  // Les profils fictifs ont un mot de passe connu (code source public) : connexion par mot de passe
  // interdite hors mode démo, sinon n'importe qui pourrait se faire passer pour eux.
  if (user.isDemo && !isDemoMode()) {
    await recordFailure("login-ip", ipKey);
    await logSecurityEvent("login_demo_blocked", { account: user.id });
    throw new AppError("UNAUTHENTICATED", "Email ou mot de passe incorrect.");
  }
  if (user.status === "SUSPENDED") throw new AppError("ACCOUNT_SUSPENDED", "Ce compte est suspendu.");
  const session = await createSession(user.id);
  return { id: user.id, username: user.username, ...session };
}

/** Connexion en un clic à un profil fictif : uniquement en DEMO_MODE, uniquement pour les comptes démo. */
export async function demoLogin(username: string) {
  if (!isDemoMode()) throw new AppError("FORBIDDEN", "Le mode démo est désactivé.");
  await limitByIp("demo-login");
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !user.isDemo || user.status !== "ACTIVE") throw new AppError("NOT_FOUND", "Profil démo introuvable.");
  const session = await createSession(user.id);
  return { id: user.id, username: user.username, ...session };
}

export async function listDemoAccounts() {
  if (!isDemoMode()) return [];
  // Une seule requête : la base de production n'accepte qu'une connexion par fonction.
  // Toujours les mêmes profils mis en avant, même avec une centaine de profils fictifs.
  const all = await prisma.user.findMany({
    where: { isDemo: true, status: "ACTIVE", username: { in: FEATURED_DEMO } },
    select: { username: true, name: true, photoUrl: true, city: true, role: true, _count: { select: { hostedMoments: true } } },
  });
  return all.sort((a, b) => FEATURED_DEMO.indexOf(a.username) - FEATURED_DEMO.indexOf(b.username));
}

export async function logout() {
  await destroySession();
}

export async function getMyProfile(viewerIn: Viewer | null) {
  const viewer = requireActive(viewerIn);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id } });
  return {
    id: u.id,
    email: u.email,
    phone: u.phone,
    name: u.name,
    username: u.username,
    bio: u.bio,
    city: u.city,
    interests: u.interests,
    likedCategories: u.likedCategories,
    photoUrl: u.photoUrl,
    showPastMoments: u.showPastMoments,
    autoplayVideos: u.autoplayVideos,
    instagram: u.instagram,
    gallery: u.gallery,
    gender: u.gender,
    genderLabel: u.genderLabel,
    grammar: u.grammar,
    showAdult: u.showAdult,
    adultConfirmedAt: u.adultConfirmedAt ? u.adultConfirmedAt.toISOString() : null,
    /** Âge déjà connu par la date de naissance (18 ans ou plus, sinon elle est refusée) : pas de case « j'ai 18 ans ». */
    ageKnown: !!u.birthDate,
    isDemo: u.isDemo,
    role: u.role,
    verified: !!u.photoVerifiedAt && !!u.photoUrl,
    /** Lancement sur invitation : false tant que le compte est en liste d'attente (les apps montrent alors la demande d'entrée). */
    member: isMember(viewer),
  };
}

/**
 * Moments 18+ : opt-in explicite. Pour l'activer, la personne accepte les règles (consentement, respect,
 * discrétion). Elle confirme avoir 18 ans seulement si sa date de naissance n'est pas encore connue :
 * une date de naissance de moins de 18 ans est refusée dès la saisie. Désactivable à tout moment.
 */
export async function setAdultSpace(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const input = z.object({ enable: z.boolean(), confirm18: z.boolean().default(false), acceptRules: z.boolean().default(false) }).parse(raw ?? {});
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { adultConfirmedAt: true, birthDate: true } });
  if (input.enable && u.birthDate && ageOn(u.birthDate) < 18) {
    throw new AppError("UNDERAGE", "Les Moments 18+ sont réservés aux personnes de 18 ans et plus.");
  }
  if (input.enable && !input.acceptRules) {
    throw new AppError("VALIDATION", "Accepte les règles des Moments 18+.");
  }
  if (input.enable && !u.birthDate && !input.confirm18) {
    throw new AppError("VALIDATION", "Confirme avoir 18 ans ou plus.");
  }
  await prisma.user.update({
    where: { id: viewer.id },
    data: { showAdult: input.enable, ...(input.enable && !u.adultConfirmedAt ? { adultConfirmedAt: new Date() } : {}) },
  });
  return { showAdult: input.enable };
}

/** Refuse un média qui n'a pas été envoyé par ce membre (ni visuel démo, ni déjà sur son profil). */
async function assertOwnMedia(userId: string, urls: (string | null | undefined)[], keep: (string | null | undefined)[]) {
  const foreign = await foreignMedia(userId, urls, keep);
  if (foreign.length) throw new AppError("FORBIDDEN", "Cette photo n'a pas été envoyée depuis ton compte.");
}

const photosSchema = z.object({ photoUrl: profileSchema.shape.photoUrl, gallery: profileSchema.shape.gallery });

/** Enregistre tout de suite la photo de profil (et la galerie) dès l'envoi, sans attendre « Enregistrer ». */
export async function updateMyPhotos(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const input = photosSchema.parse(raw ?? {});
  const before = await prisma.user.findUnique({ where: { id: viewer.id }, select: { photoUrl: true, gallery: true } });
  await assertOwnMedia(viewer.id, [input.photoUrl, ...(input.gallery ?? [])], [before?.photoUrl, ...(before?.gallery ?? [])]);
  await prisma.user.update({
    where: { id: viewer.id },
    data: {
      ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
      ...(input.gallery !== undefined ? { gallery: [...new Set(input.gallery)] } : {}),
    },
  });
  if (input.photoUrl !== undefined && (before?.photoUrl ?? null) !== (input.photoUrl ?? null)) {
    await onProfilePhotoChanged(viewer.id, input.photoUrl ?? null);
    if (before?.photoUrl) await deleteUserMedia(before.photoUrl, viewer.id);
  }
  if (input.gallery !== undefined) for (const url of before?.gallery ?? []) if (!input.gallery.includes(url) && url !== input.photoUrl) await deleteUserMedia(url, viewer.id);
  return { photoUrl: input.photoUrl ?? before?.photoUrl ?? null };
}

export async function updateMyProfile(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  const input = profileSchema.parse(raw);
  const before = await prisma.user.findUnique({ where: { id: viewer.id }, select: { photoUrl: true, gallery: true } });
  const { instagram, gallery, gender, genderLabel, ...rest } = input;
  await assertOwnMedia(viewer.id, [input.photoUrl, ...(gallery ?? [])], [before?.photoUrl, ...(before?.gallery ?? [])]);
  await prisma.user.update({
    where: { id: viewer.id },
    data: {
      ...rest,
      interests: [...new Set(input.interests.map((i) => i.toLowerCase()))],
      ...(instagram !== undefined ? { instagram: instagram ? instagram.toLowerCase() : null } : {}),
      ...(gallery !== undefined ? { gallery: [...new Set(gallery)] } : {}),
      ...(gender !== undefined ? { gender, genderLabel: gender === "other" ? genderLabel || null : null } : {}),
    },
  });
  if (input.photoUrl !== undefined && (before?.photoUrl ?? null) !== (input.photoUrl ?? null)) await onProfilePhotoChanged(viewer.id, input.photoUrl ?? null);
  if (before?.photoUrl && input.photoUrl !== undefined && before.photoUrl !== input.photoUrl && !(gallery ?? before.gallery).includes(before.photoUrl)) await deleteUserMedia(before.photoUrl, viewer.id);
  if (gallery !== undefined) for (const url of before?.gallery ?? []) if (!gallery.includes(url) && url !== (input.photoUrl ?? before?.photoUrl)) await deleteUserMedia(url, viewer.id);
  return getMyProfile(viewer);
}

/**
 * Profil public. Jamais d'email ni d'adresse. Les Moments vécus n'apparaissent que si la
 * personne l'autorise, et seulement pour les Moments visibles publiquement.
 */
export async function getPublicProfile(viewer: Viewer | null, username: string) {
  const u = await prisma.user.findUnique({ where: { username: username.toLowerCase() } });
  if (!u || u.status === "DELETED") throw new AppError("NOT_FOUND", "Ce profil n'existe pas.");
  if (viewer && (await isBlockedBetween(viewer.id, u.id))) throw new AppError("NOT_FOUND", "Ce profil n'existe pas.");
  const isSelf = viewer?.id === u.id;
  const viewerBlocked = viewer
    ? !!(await prisma.block.findUnique({ where: { blockerId_blockedId: { blockerId: viewer.id, blockedId: u.id } } }))
    : false;
  const suspended = u.status === "SUSPENDED";
  // Requêtes séquentielles : une seule connexion à la base en production.
  const hosted = suspended ? [] : await hostedMoments(viewer, u.id);
  const attended = suspended || !(u.showPastMoments || isSelf) ? [] : await attendedMoments(viewer, u.id);
  const rep = (await reputations([u.id])).get(u.id) ?? null;
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    bio: u.bio,
    city: u.city,
    interests: u.interests,
    photoUrl: u.photoUrl,
    isDemo: u.isDemo,
    verified: !!u.photoVerifiedAt && !!u.photoUrl && !suspended,
    tier: suspended ? ("free" as const) : tierOf(u),
    suspended,
    isSelf,
    viewerBlocked,
    memberSince: u.createdAt.toISOString(),
    grammar: u.grammar,
    showPastMoments: u.showPastMoments,
    instagram: suspended ? null : u.instagram,
    gallery: suspended ? [] : u.gallery,
    reputation: rep ? { avg: rep.avg, count: rep.count, hostAvg: rep.hostAvg, hostCount: rep.hostCount, criteria: rep.criteria, badges: rep.badges, qualities: rep.qualities, againPct: rep.againPct } : null,
    hosted,
    attended,
  };
}

/**
 * Suppression de compte (politique documentée dans docs/ARCHITECTURE.md) :
 * - Moments à venir annulés et participants prévenus ;
 * - demandes et participations retirées ;
 * - données personnelles anonymisées, sessions supprimées ;
 * - le compte reste comme coquille « DELETED » pour l'intégrité des signalements.
 */
export async function deleteMyAccount(viewerIn: Viewer | null, confirmUsername: string) {
  const viewer = requireActive(viewerIn);
  if (confirmUsername.trim().toLowerCase() !== viewer.username) {
    throw new AppError("VALIDATION", "Saisis ton pseudo pour confirmer la suppression.");
  }
  const media = await prisma.user.findUnique({ where: { id: viewer.id }, select: { photoUrl: true, gallery: true } });
  const ownUploads = (await prisma.upload.findMany({ where: { userId: viewer.id, purpose: "avatar" }, select: { url: true } })).map((u) => u.url);
  const selfies = (await prisma.photoVerification.findMany({ where: { userId: viewer.id }, select: { selfieUrl: true } })).map((v) => v.selfieUrl).filter(Boolean);
  await endBillingForDeletedAccount(viewer.id);
  await prisma.$transaction(async (tx) => {
    const upcoming = await tx.moment.findMany({
      where: { hostId: viewer.id, status: { in: ["PUBLISHED", "DRAFT"] }, startsAt: { gt: new Date() } },
      select: { id: true, title: true },
    });
    for (const m of upcoming) {
      const members = await tx.momentMembership.findMany({
        where: { momentId: m.id, status: { in: ["ACCEPTED", "PENDING"] } },
        select: { userId: true },
      });
      await notifyMany(tx, members.map((x) => x.userId), {
        type: "MOMENT_CANCELLED",
        momentId: m.id,
        body: `« ${m.title} » a été annulé : l'hôte a supprimé son compte.`,
      });
    }
    await tx.moment.updateMany({
      where: { id: { in: upcoming.map((m) => m.id) } },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: "Compte de l'hôte supprimé." },
    });
    await tx.momentMembership.updateMany({
      where: { userId: viewer.id, status: { in: ["PENDING", "ACCEPTED"] } },
      data: { status: "CANCELLED", respondedAt: new Date() },
    });
    await tx.photoVerification.deleteMany({ where: { userId: viewer.id } });
    await tx.notification.deleteMany({ where: { userId: viewer.id } });
    await tx.session.deleteMany({ where: { userId: viewer.id } });
    await tx.user.update({
      where: { id: viewer.id },
      data: {
        status: "DELETED",
        email: `deleted+${viewer.id}@upclose.invalid`,
        username: `supprime_${viewer.id.slice(-10)}`,
        name: "Compte supprimé",
        bio: "",
        photoUrl: null,
        city: "",
        interests: [],
        passwordHash: null,
        googleId: null,
        facebookId: null,
        phone: null,
        phoneVerifiedAt: null,
        photoVerifiedAt: null,
        gallery: [],
        instagram: null,
        birthDate: null,
        appleId: null,
        emailVerifiedAt: null,
        likedCategories: [],
        adultConfirmedAt: null,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      },
    });
    await tx.availability.deleteMany({ where: { userId: viewer.id } });
    await tx.profileView.deleteMany({ where: { OR: [{ viewerId: viewer.id }, { ownerId: viewer.id }] } });
    await tx.authToken.deleteMany({ where: { userId: viewer.id } });
  });
  // Photos de profil et de galerie : seulement les fichiers envoyés par ce compte (jamais ceux d'un autre).
  for (const url of new Set([media?.photoUrl, ...(media?.gallery ?? []), ...ownUploads])) await deleteUserMedia(url, viewer.id);
  for (const url of new Set(selfies)) await deleteStoredFile(url);
  await destroySession();
  return { deleted: true };
}

/** Page « Avis » d'un profil : la note, ses critères et les Moments qui l'ont construite. */
export async function getProfileReviews(viewer: Viewer | null, username: string) {
  const u = await prisma.user.findUnique({ where: { username: username.toLowerCase() } });
  if (!u || u.status !== "ACTIVE") throw new AppError("NOT_FOUND", "Ce profil n'existe pas.");
  if (viewer && (await isBlockedBetween(viewer.id, u.id))) throw new AppError("NOT_FOUND", "Ce profil n'existe pas.");
  const reputation = (await reputations([u.id])).get(u.id) ?? null;
  const { moments, hidden } = await ratedMoments(viewer, u);
  return { name: u.name, username: u.username, isDemo: u.isDemo, grammar: u.grammar, reputation, moments, hidden };
}
