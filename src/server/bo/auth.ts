/**
 * Accès au back-office : identifiant + mot de passe propres au back-office (table BoAccount),
 * indépendants des comptes et de la session de l'app, sans Google.
 *
 * - Le propriétaire crée les accès de l'équipe dans « Équipe », avec un rôle qui fixe les permissions.
 * - Mots de passe hachés (scrypt). Tentatives limitées par adresse IP et par identifiant.
 * - Après connexion, un cookie signé « upclose_bo » ouvre le back-office pendant 12 heures. Un nouveau
 *   mot de passe ou un accès désactivé ferme aussitôt les accès déjà ouverts.
 * - Toutes les entrées, échecs et actions sont écrits dans AuditEvent (action « bo.* »).
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { BoAccount } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Viewer } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { AppError } from "@/lib/errors";
import { logSecurityEvent, assertUnderLimit, recordFailure, clientIp, fingerprint, limitByIp } from "@/server/security";
import { actionEmail, publicBaseUrl, sendEmail } from "@/server/email";

export const BO_COOKIE = "upclose_bo";
const BO_HOURS = 12;
export const BO_PASSWORD_MIN = 12;

/* ---------- Rôles et permissions ---------- */

export type BoPerm = "stats" | "members" | "act" | "moderate" | "export" | "settings" | "team";
export type BoRole = "owner" | "admin" | "moderator" | "viewer";

export const BO_ROLES: Record<BoRole, { label: string; help: string; perms: BoPerm[] }> = {
  owner: { label: "Propriétaire", help: "Tout, y compris la gestion de l'équipe", perms: ["stats", "members", "act", "moderate", "export", "settings", "team"] },
  admin: { label: "Administrateur", help: "Tout, sauf la gestion de l'équipe", perms: ["stats", "members", "act", "moderate", "export", "settings"] },
  moderator: { label: "Modérateur", help: "Membres, accès, Moments et modération (pas les chiffres ni les exports)", perms: ["members", "act", "moderate"] },
  viewer: { label: "Lecture seule", help: "Voit les chiffres et les membres, ne peut rien modifier", perms: ["stats", "members"] },
};

export const isBoRole = (r: string): r is BoRole => r in BO_ROLES;

/** Administrateur du back-office, au format attendu par les fonctions serveur (rôle ADMIN de l'app). */
export type BoViewer = Viewer & { bo: { accountId: string; username: string; role: BoRole; perms: BoPerm[] } };

export function can(v: BoViewer | null, perm: BoPerm): boolean {
  return !!v && v.bo.perms.includes(perm);
}

function asViewer(a: BoAccount): BoViewer {
  const role: BoRole = isBoRole(a.role) ? a.role : "viewer";
  const viewer = {
    id: a.id, role: "ADMIN", status: "ACTIVE", name: a.name, username: a.username, photoUrl: null, isDemo: false, city: "",
    emailVerifiedAt: null, phoneVerifiedAt: null, showAdult: false, adultConfirmedAt: null, premiumUntil: null, premiumPlan: null,
  } as unknown as Viewer;
  return { ...viewer, bo: { accountId: a.id, username: a.username, role, perms: BO_ROLES[role].perms } };
}

/* ---------- Cookie du back-office ---------- */

function masterKey(): Buffer {
  const secret = process.env.BO_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") throw new AppError("FORBIDDEN", "Back-office non configuré (BO_SECRET manquant).");
    return createHash("sha256").update("upclose-bo-dev-only").digest();
  }
  return createHash("sha256").update(`upclose-bo:${secret}`).digest();
}

function sign(payload: string): string {
  return createHmac("sha256", masterKey()).update(`bo-cookie:${payload}`).digest("base64url");
}

/** Version de l'accès : change avec le mot de passe, ce qui invalide les cookies déjà émis. */
const versionOf = (a: BoAccount) => String(a.passwordChangedAt.getTime());

function cookieValue(a: BoAccount): { value: string; expires: Date } {
  const expires = new Date(Date.now() + BO_HOURS * 3600 * 1000);
  const payload = `${a.id}.${expires.getTime()}.${versionOf(a)}`;
  return { value: `${payload}.${sign(payload)}`, expires };
}

export function readCookie(raw: string | undefined): { id: string; version: string } | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const [id, exp, version, mac] = parts;
  const expected = Buffer.from(sign(`${id}.${exp}.${version}`));
  const got = Buffer.from(mac);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  if (Number(exp) < Date.now()) return null;
  return { id, version };
}

async function openBo(a: BoAccount) {
  const { value, expires } = cookieValue(a);
  (await cookies()).set(BO_COOKIE, value, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", expires });
}

export async function closeBo() {
  (await cookies()).delete(BO_COOKIE);
}

/* ---------- Connexion ---------- */

// Calcul factice quand l'identifiant n'existe pas : même durée de réponse, rien n'est révélé.
const DUMMY_HASH = `scrypt$${"A".repeat(22)}==$${"A".repeat(86)}==`;

export const normalizeUsername = (s: string) => s.trim().replace(/^@/, "").toLowerCase();

export async function boLogin(login: string, password: string) {
  const username = normalizeUsername(login);
  const ip = fingerprint(await clientIp());
  await assertUnderLimit("login-ip", `bo:${ip}`);
  await assertUnderLimit("login-account", `bo:${username}`);
  const account = username ? await prisma.boAccount.findFirst({ where: { OR: [{ username }, { email: username }] } }) : null;
  const good = await verifyPassword(password, account?.passwordHash ?? DUMMY_HASH);
  if (!account || !good || account.disabledAt) {
    await recordFailure("login-ip", `bo:${ip}`);
    await recordFailure("login-account", `bo:${username}`);
    await logSecurityEvent("login_failed", { path: "/bo/connexion", login: username.slice(0, 40) });
    if (account) await logEvent(account.id, "bo.login_failed", "bo", account.id, account.disabledAt && good ? "accès désactivé" : "mot de passe faux");
    throw new AppError("UNAUTHENTICATED", "Identifiant ou mot de passe incorrect.");
  }
  await prisma.boAccount.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
  await openBo(account);
  await logEvent(account.id, "bo.login", "bo", account.id);
  return { ok: true };
}

/** Compte du back-office connecté (cookie valide, accès actif, mot de passe inchangé depuis). */
export async function boViewer(): Promise<BoViewer | null> {
  try {
    const c = readCookie((await cookies()).get(BO_COOKIE)?.value);
    if (!c) return null;
    const a = await prisma.boAccount.findUnique({ where: { id: c.id } });
    if (!a || a.disabledAt || versionOf(a) !== c.version) return null;
    return asViewer(a);
  } catch {
    return null;
  }
}

/** Première page que ce rôle peut ouvrir. */
export function homeFor(v: BoViewer): string {
  if (can(v, "stats")) return "/bo";
  if (can(v, "moderate")) return "/bo/moderation";
  return "/bo/membres";
}

/** À appeler en tête de chaque page du back-office, avec la permission qu'elle demande. */
export async function requireBo(perm?: BoPerm): Promise<BoViewer> {
  const v = await boViewer();
  if (!v) redirect("/bo/connexion");
  if (perm && !can(v, perm)) redirect(homeFor(v));
  return v;
}

/** Pour les routes API : même contrôle, en erreur plutôt qu'en redirection. */
export async function assertBo(perm?: BoPerm): Promise<BoViewer> {
  const v = await boViewer();
  if (!v) throw new AppError("FORBIDDEN", "Accès réservé au back-office.");
  if (perm && !can(v, perm)) {
    await logEvent(v.id, "bo.denied", "bo", v.id, perm);
    throw new AppError("FORBIDDEN", "Ton accès ne permet pas cette action.");
  }
  return v;
}

/** Modération depuis le back-office via les routes /api/admin (sans session de l'app). */
export async function boModerator(): Promise<BoViewer | null> {
  const v = await boViewer();
  return can(v, "moderate") ? v : null;
}

export async function logEvent(actorId: string, action: string, targetType: string, targetId: string, note = "") {
  await prisma.auditEvent.create({ data: { actorId, action, targetType, targetId, note: note.slice(0, 500) } });
}

/* ---------- Mot de passe et équipe ---------- */

function checkPassword(password: string) {
  if (password.length < BO_PASSWORD_MIN) throw new AppError("VALIDATION", `Le mot de passe doit faire au moins ${BO_PASSWORD_MIN} caractères.`);
  if (password.length > 200) throw new AppError("VALIDATION", "Mot de passe trop long.");
}

/** Mot de passe aléatoire lisible (sans caractères ambigus), donné une seule fois à l'écran. */
export function generatePassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(18);
  let out = "";
  for (let i = 0; i < 18; i++) out += chars[bytes[i] % chars.length];
  return `${out.slice(0, 6)}-${out.slice(6, 12)}-${out.slice(12)}`;
}

export async function changeOwnPassword(v: BoViewer, current: string, next: string) {
  const a = await prisma.boAccount.findUniqueOrThrow({ where: { id: v.bo.accountId } });
  if (!(await verifyPassword(current, a.passwordHash))) throw new AppError("VALIDATION", "Le mot de passe actuel est incorrect.");
  checkPassword(next);
  const updated = await prisma.boAccount.update({ where: { id: a.id }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date() } });
  await openBo(updated);
  await logEvent(a.id, "bo.password.changed", "bo", a.id);
  return { ok: true };
}

const owners = () => prisma.boAccount.count({ where: { role: "owner", disabledAt: null } });

export async function createAccount(v: BoViewer, input: { username: string; name: string; role: string; email?: string; password?: string }) {
  const username = normalizeUsername(input.username);
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new AppError("VALIDATION", "Identifiant : 3 à 30 caractères, lettres, chiffres, point, tiret.");
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new AppError("VALIDATION", "Indique un nom.");
  if (!isBoRole(input.role)) throw new AppError("VALIDATION", "Rôle inconnu.");
  if (await prisma.boAccount.findUnique({ where: { username } })) throw new AppError("CONFLICT", "Cet identifiant est déjà pris.");
  const email = await checkEmail(input.email);
  const password = input.password || generatePassword();
  checkPassword(password);
  const a = await prisma.boAccount.create({ data: { username, name, email, role: input.role, passwordHash: await hashPassword(password), createdById: v.bo.accountId } });
  await logEvent(v.id, "bo.team.create", "bo", a.id, `${username} · ${BO_ROLES[input.role].label}`);
  return { ok: true, username, password };
}

export async function updateAccount(v: BoViewer, id: string, input: { action: "role" | "disable" | "enable" | "reset" | "email"; role?: string; email?: string }) {
  const a = await prisma.boAccount.findUnique({ where: { id } });
  if (!a) throw new AppError("NOT_FOUND", "Accès introuvable.");
  const self = a.id === v.bo.accountId;
  const lastOwner = a.role === "owner" && !a.disabledAt && (await owners()) <= 1;
  switch (input.action) {
    case "role": {
      if (!input.role || !isBoRole(input.role)) throw new AppError("VALIDATION", "Rôle inconnu.");
      if (lastOwner && input.role !== "owner") throw new AppError("CONFLICT", "Il faut garder au moins un propriétaire.");
      await prisma.boAccount.update({ where: { id }, data: { role: input.role } });
      await logEvent(v.id, "bo.team.role", "bo", id, `${a.username} · ${BO_ROLES[input.role].label}`);
      return { ok: true };
    }
    case "disable": {
      if (self) throw new AppError("CONFLICT", "Tu ne peux pas désactiver ton propre accès.");
      if (lastOwner) throw new AppError("CONFLICT", "Il faut garder au moins un propriétaire.");
      await prisma.boAccount.update({ where: { id }, data: { disabledAt: new Date() } });
      await logEvent(v.id, "bo.team.disable", "bo", id, a.username);
      return { ok: true };
    }
    case "enable": {
      await prisma.boAccount.update({ where: { id }, data: { disabledAt: null } });
      await logEvent(v.id, "bo.team.enable", "bo", id, a.username);
      return { ok: true };
    }
    case "email":
      return setAccountEmail(v, id, input.email ?? "");
    case "reset": {
      if (self) throw new AppError("CONFLICT", "Change ton propre mot de passe dans « Mon compte ».");
      const password = generatePassword();
      await prisma.boAccount.update({ where: { id }, data: { passwordHash: await hashPassword(password), passwordChangedAt: new Date() } });
      await logEvent(v.id, "bo.team.reset", "bo", id, a.username);
      return { ok: true, username: a.username, password };
    }
  }
}

/* ---------- E-mail et mot de passe oublié ---------- */

const emailSchema = z.string().trim().toLowerCase().email("Adresse e-mail invalide.").max(160);

/** Adresse facultative, unique parmi les accès. */
async function checkEmail(raw: string | undefined | null, exceptId?: string): Promise<string | null> {
  if (!raw || !raw.trim()) return null;
  const email = emailSchema.parse(raw);
  const taken = await prisma.boAccount.findUnique({ where: { email } });
  if (taken && taken.id !== exceptId) throw new AppError("CONFLICT", "Cette adresse est déjà utilisée par un autre accès.");
  return email;
}

export async function setOwnEmail(v: BoViewer, raw: string) {
  const email = await checkEmail(raw, v.bo.accountId);
  await prisma.boAccount.update({ where: { id: v.bo.accountId }, data: { email } });
  await logEvent(v.id, "bo.email.changed", "bo", v.id);
  return { ok: true, email };
}

export async function setAccountEmail(v: BoViewer, id: string, raw: string) {
  const email = await checkEmail(raw, id);
  const a = await prisma.boAccount.update({ where: { id }, data: { email } });
  await logEvent(v.id, "bo.team.email", "bo", id, a.username);
  return { ok: true };
}

const RESET_TYPE = "bo:reset";
const RESET_MINUTES = 30;
const BO_URL = () => (process.env.BO_URL ?? (process.env.NODE_ENV === "production" ? "https://admin.upclose.world" : "")).replace(/\/$/, "");

/** Envoie un lien (30 min, usage unique) à l'adresse de l'accès. Réponse identique dans tous les cas. */
export async function requestBoReset(login: string) {
  await limitByIp("password-forgot");
  const key = normalizeUsername(login);
  const a = key ? await prisma.boAccount.findFirst({ where: { OR: [{ username: key }, { email: key }], disabledAt: null } }) : null;
  if (a?.email) {
    const token = randomBytes(32).toString("base64url");
    await prisma.auditEvent.create({ data: { actorId: a.id, action: "bo.reset.requested", targetType: RESET_TYPE, targetId: a.id, note: createHash("sha256").update(token).digest("hex") } });
    const base = BO_URL() || `${await publicBaseUrl()}/bo`;
    const url = `${base}/nouveau-mot-de-passe?jeton=${token}`;
    await sendEmail(actionEmail({
      to: a.email,
      subject: "Back-office Upclose : nouveau mot de passe",
      greeting: `Bonjour ${a.name},`,
      intro: `Tu as demandé à changer le mot de passe de ton accès au back-office (identifiant : ${a.username}).`,
      cta: "Choisir un nouveau mot de passe",
      url,
      outro: `Ce lien est valable ${RESET_MINUTES} minutes et ne sert qu'une fois. Si tu n'as rien demandé, ignore cet e-mail : ton mot de passe reste inchangé.`,
    }));
  } else {
    await logSecurityEvent("token_invalid", { path: "/bo/mot-de-passe-oublie" });
  }
  return { ok: true, message: "Si cet accès a une adresse e-mail, un lien vient d'y être envoyé. Pense à regarder dans les indésirables." };
}

export async function resetBoPassword(token: string, next: string) {
  await limitByIp("password-reset");
  const hash = createHash("sha256").update(token).digest("hex");
  const row = await prisma.auditEvent.findFirst({ where: { targetType: RESET_TYPE, note: hash, action: "bo.reset.requested", createdAt: { gt: new Date(Date.now() - RESET_MINUTES * 60_000) } } });
  if (!row) throw new AppError("VALIDATION", "Ce lien a expiré ou a déjà servi. Demande-en un nouveau.");
  checkPassword(next);
  const a = await prisma.boAccount.findUnique({ where: { id: row.targetId } });
  if (!a || a.disabledAt) throw new AppError("VALIDATION", "Ce lien a expiré ou a déjà servi. Demande-en un nouveau.");
  // Usage unique : ce lien et tous les autres liens en cours de ce compte sont annulés.
  await prisma.auditEvent.updateMany({ where: { targetType: RESET_TYPE, targetId: a.id, action: "bo.reset.requested" }, data: { action: "bo.reset.used" } });
  const updated = await prisma.boAccount.update({ where: { id: a.id }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date() } });
  await openBo(updated);
  await logEvent(a.id, "bo.password.reset", "bo", a.id, "par lien e-mail");
  return { ok: true };
}

/* ---------- API pour une IA ---------- */

/** Clé de l'API du back-office (pour une IA ou un outil externe), en lecture : en-tête Authorization: Bearer. */
export function apiTokenOk(req: Request): boolean {
  const expected = process.env.BO_API_TOKEN;
  if (!expected || expected.length < 32) return false;
  const got = /^Bearer\s+(\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  const a = createHash("sha256").update(got).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
