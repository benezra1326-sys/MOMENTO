import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { AppError } from "./errors";

export const SESSION_COOKIE = "momento_session";
const SESSION_DAYS = 30;

export type Viewer = Pick<User, "id" | "role" | "status" | "name" | "username" | "photoUrl" | "isDemo" | "city" | "emailVerifiedAt" | "phoneVerifiedAt" | "showAdult" | "adultConfirmedAt" | "premiumUntil" | "premiumPlan"> & { accessStatus?: string; grammar?: string | null; photoVerifiedAt?: Date | null; birthDate?: Date | null; verificationPending?: boolean };

const viewerSelect = {
  id: true, role: true, status: true, name: true, username: true, photoUrl: true, isDemo: true, city: true, emailVerifiedAt: true, phoneVerifiedAt: true, showAdult: true, adultConfirmedAt: true, premiumUntil: true, premiumPlan: true, photoVerifiedAt: true, birthDate: true, accessStatus: true, grammar: true,
  verifications: { where: { status: "PENDING" }, select: { id: true }, take: 1 },
} as const;

export function hashSecret(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

const hashToken = hashSecret;

/** En-tête envoyé par les apps iPhone et Android : la session leur est rendue sous forme de jeton. */
export const MOBILE_CLIENT_HEADER = "x-upclose-client";

/** Vrai quand la requête vient des apps natives (elles n'utilisent pas le cookie du site). */
export async function isMobileClient(): Promise<boolean> {
  try {
    return (await headers()).get(MOBILE_CLIENT_HEADER) === "mobile";
  } catch {
    return false;
  }
}

/** Jeton « Authorization: Bearer … » des apps natives, s'il y en a un. */
async function bearerToken(): Promise<string | null> {
  try {
    const value = (await headers()).get("authorization") ?? "";
    const m = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(value.trim());
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/**
 * Ouvre une session. Le site la garde dans un cookie httpOnly ; les apps natives reçoivent en plus le
 * jeton (renvoyé seulement à leurs requêtes) pour l'envoyer en « Authorization: Bearer ».
 */
export async function createSession(userId: string): Promise<{ sessionToken?: string }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await prisma.session.create({ data: { id: hashToken(token), userId, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return (await isMobileClient()) ? { sessionToken: token } : {};
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? (await bearerToken());
  if (token) await prisma.session.deleteMany({ where: { id: hashToken(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Utilisateur connecté, ou null. Un compte supprimé n'a plus de session valide. */
export async function getViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? (await bearerToken());
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: { select: viewerSelect } },
  });
  if (!session || session.expiresAt < new Date() || session.user.status === "DELETED") return null;
  const { verifications, ...user } = session.user;
  return { ...user, verificationPending: verifications.length > 0 };
}

/** Variante tolérante pour l'affichage : une base injoignable ne doit pas faire tomber la page. */
export async function getViewerSafe(): Promise<Viewer | null> {
  try {
    return await getViewer();
  } catch {
    return null;
  }
}

/** Exige une session active (non suspendue) pour une mutation. */
export function requireActive(viewer: Viewer | null): Viewer {
  if (!viewer) throw new AppError("UNAUTHENTICATED", "Connecte-toi pour continuer.");
  if (viewer.status === "SUSPENDED") throw new AppError("ACCOUNT_SUSPENDED", "Ton compte est suspendu.");
  if (viewer.status !== "ACTIVE") throw new AppError("FORBIDDEN", "Compte indisponible.");
  return viewer;
}

/**
 * Vérification d'adresse exigée pour créer, rejoindre ou inviter. Activée explicitement par
 * REQUIRE_EMAIL_VERIFICATION=true, une fois l'envoi d'e-mails configuré vers tous les destinataires
 * (domaine vérifié chez le fournisseur) : sinon des personnes resteraient bloquées sans lien.
 */
export function emailVerificationRequired(): boolean {
  return process.env.REQUIRE_EMAIL_VERIFICATION === "true";
}

/** Comme requireActive, plus l'adresse e-mail confirmée quand la vérification est exigée. */
export function requireVerified(viewer: Viewer | null): Viewer {
  const v = requireActive(viewer);
  if (!v.isDemo && !v.emailVerifiedAt && !v.phoneVerifiedAt && emailVerificationRequired()) {
    throw new AppError("EMAIL_NOT_VERIFIED", "Confirme ton adresse e-mail pour continuer : le lien est dans ta boîte de réception.");
  }
  return v;
}

/**
 * Profil vérifié (vidéo guidée comparée à la photo) : obligatoire pour publier une dispo,
 * créer un Moment ou en rejoindre un. Les comptes fictifs du jeu de démonstration en sont dispensés.
 */
export function requireCertified(viewer: Viewer | null): Viewer {
  const v = requireMember(requireVerified(viewer));
  if (v.isDemo || process.env.REQUIRE_PROFILE_CERTIFICATION === "false") return v;
  if (!v.photoVerifiedAt || !v.photoUrl) {
    if (v.verificationPending && v.photoUrl) {
      throw new AppError("CERTIFICATION_PENDING", "Ta vérification est en cours : on te prévient dès qu'elle est validée, en général en quelques heures.");
    }
    throw new AppError("CERTIFICATION_REQUIRED", "Vérifie ton profil pour continuer : une courte vidéo de ton visage, moins d'une minute.");
  }
  return v;
}

/** Ferme toutes les sessions d'un compte (après un changement de mot de passe). */
export async function destroyAllSessions(userId: string) {
  await prisma.session.deleteMany({ where: { userId } });
}

/** Lancement sur invitation : activé sauf INVITE_ONLY=false (réouverture à tous d'un seul réglage). */
export function inviteOnly(): boolean {
  return process.env.INVITE_ONLY !== "false";
}

/** Membre à part entière (invité, accepté depuis la liste d'attente, ou compte d'avant le lancement sur invitation). */
export function isMember(v: Pick<Viewer, "isDemo" | "role" | "accessStatus"> | null): boolean {
  if (!v) return false;
  if (!inviteOnly() || v.isDemo || v.role === "ADMIN") return true;
  return (v.accessStatus ?? "MEMBER") === "MEMBER";
}

/** Exige d'être membre : les personnes en liste d'attente ne voient ni ne rejoignent de Moments. */
export function requireMember(viewer: Viewer | null): Viewer {
  const v = requireActive(viewer);
  if (!isMember(v)) throw new AppError("WAITLIST", "Upclose s'ouvre sur invitation pour garder la confiance. Ta demande est sur la liste d'attente.");
  return v;
}
