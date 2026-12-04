/**
 * Accès au back-office : compte ADMIN + double authentification (code à 6 chiffres d'une appli
 * comme Google Authenticator, norme TOTP RFC 6238).
 *
 * - Le secret TOTP de chaque admin est chiffré (AES-256-GCM, clé dérivée de BO_SECRET) et rangé dans
 *   AuditEvent (targetType « bo:totp », targetId = id du compte) : pas de nouvelle table à migrer.
 * - Après un code valide, un cookie signé « upclose_bo » ouvre le back-office pendant 12 heures.
 * - Toutes les entrées, échecs et actions sont écrits dans AuditEvent (action « bo.* »).
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getViewerSafe, type Viewer } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { logSecurityEvent, assertUnderLimit, recordFailure } from "@/server/security";

export const BO_COOKIE = "upclose_bo";
const BO_HOURS = 12;
const TOTP_TYPE = "bo:totp";

function masterKey(): Buffer {
  const secret = process.env.BO_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") throw new AppError("FORBIDDEN", "Back-office non configuré (BO_SECRET manquant).");
    return createHash("sha256").update("upclose-bo-dev-only").digest();
  }
  return createHash("sha256").update(`upclose-bo:${secret}`).digest();
}

/* ---------- TOTP ---------- */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.replace(/=+$/, "").replace(/\s/g, "").toUpperCase();
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) continue;
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function totpAt(secretB32: string, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", base32Decode(secretB32)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

/** Code valide maintenant, ou dans la fenêtre de 30 s avant/après (décalage d'horloge du téléphone). */
export function verifyTotp(secretB32: string, code: string, now = Date.now()): boolean {
  const clean = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  const c = Math.floor(now / 30_000);
  return [-1, 0, 1].some((d) => {
    const a = Buffer.from(totpAt(secretB32, c + d));
    return timingSafeEqual(a, Buffer.from(clean));
  });
}

/* ---------- Secret chiffré ---------- */

function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", masterKey(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

function decrypt(box: string): string | null {
  try {
    const [iv, tag, enc] = box.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", masterKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

type TotpState = { secret: string; enrolled: boolean } | null;

export async function totpState(userId: string): Promise<TotpState> {
  const row = await prisma.auditEvent.findFirst({ where: { targetType: TOTP_TYPE, targetId: userId }, orderBy: { createdAt: "desc" } });
  if (!row) return null;
  const secret = decrypt(row.note);
  if (!secret) return null;
  return { secret, enrolled: row.action === "bo.totp.enrolled" };
}

/** Prépare un secret (pas encore actif) pour l'admin qui n'a pas encore activé la double authentification. */
export async function pendingSecret(userId: string): Promise<string> {
  const state = await totpState(userId);
  if (state?.enrolled) throw new AppError("CONFLICT", "La double authentification est déjà active.");
  if (state) return state.secret;
  const secret = base32Encode(randomBytes(20));
  await prisma.auditEvent.create({ data: { actorId: userId, action: "bo.totp.pending", targetType: TOTP_TYPE, targetId: userId, note: encrypt(secret) } });
  return secret;
}

/* ---------- Cookie du back-office ---------- */

function sign(payload: string): string {
  return createHmac("sha256", masterKey()).update(`bo-cookie:${payload}`).digest("base64url");
}

function cookieValue(userId: string): { value: string; expires: Date } {
  const expires = new Date(Date.now() + BO_HOURS * 3600 * 1000);
  const payload = `${userId}.${expires.getTime()}`;
  return { value: `${payload}.${sign(payload)}`, expires };
}

function readCookie(raw: string | undefined): string | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, mac] = parts;
  const expected = Buffer.from(sign(`${userId}.${exp}`));
  const got = Buffer.from(mac);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  if (Number(exp) < Date.now()) return null;
  return userId;
}

export async function openBo(userId: string) {
  const { value, expires } = cookieValue(userId);
  (await cookies()).set(BO_COOKIE, value, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", expires });
}

export async function closeBo() {
  (await cookies()).delete(BO_COOKIE);
}

/** Vérifie le code et ouvre le back-office. Première fois : le code confirme aussi l'activation. */
export async function checkCode(viewer: Viewer | null, code: string) {
  if (!viewer || viewer.role !== "ADMIN") {
    await logSecurityEvent("admin_denied", { userId: viewer?.id, path: "/bo/2fa" });
    throw new AppError("FORBIDDEN", "Accès refusé.");
  }
  await assertUnderLimit("login-account", `bo:${viewer.id}`);
  const state = await totpState(viewer.id);
  if (!state) throw new AppError("VALIDATION", "Active d'abord la double authentification.");
  if (!verifyTotp(state.secret, code)) {
    await recordFailure("login-account", `bo:${viewer.id}`);
    await logEvent(viewer.id, "bo.login_failed", "user", viewer.id, "code faux");
    throw new AppError("UNAUTHENTICATED", "Code incorrect. Vérifie l'heure de ton téléphone et réessaie.");
  }
  if (!state.enrolled) {
    await prisma.auditEvent.updateMany({ where: { targetType: TOTP_TYPE, targetId: viewer.id }, data: { action: "bo.totp.enrolled" } });
  }
  await openBo(viewer.id);
  await logEvent(viewer.id, "bo.login", "user", viewer.id, state.enrolled ? "" : "double authentification activée");
  return { ok: true };
}

export async function logEvent(actorId: string, action: string, targetType: string, targetId: string, note = "") {
  await prisma.auditEvent.create({ data: { actorId, action, targetType, targetId, note: note.slice(0, 500) } });
}

/** Vrai si la session admin a passé la double authentification. */
export async function boViewer(): Promise<Viewer | null> {
  const viewer = await getViewerSafe();
  if (!viewer || viewer.role !== "ADMIN") return null;
  const id = readCookie((await cookies()).get(BO_COOKIE)?.value);
  return id === viewer.id ? viewer : null;
}

/** À appeler en tête de chaque page du back-office. */
export async function requireBo(): Promise<Viewer> {
  const viewer = await getViewerSafe();
  if (!viewer) redirect("/bo/connexion");
  if (viewer.role !== "ADMIN") {
    await logSecurityEvent("admin_denied", { userId: viewer.id, path: "/bo" });
    notFound();
  }
  const id = readCookie((await cookies()).get(BO_COOKIE)?.value);
  if (id !== viewer.id) redirect("/bo/connexion");
  return viewer;
}

/** Pour les routes API : même contrôle, en erreur plutôt qu'en redirection. */
export async function assertBo(): Promise<Viewer> {
  const v = await boViewer();
  if (!v) throw new AppError("FORBIDDEN", "Accès réservé au back-office.");
  return v;
}

/** Clé de l'API du back-office (pour une IA ou un outil externe), en lecture : en-tête Authorization: Bearer. */
export function apiTokenOk(req: Request): boolean {
  const expected = process.env.BO_API_TOKEN;
  if (!expected || expected.length < 32) return false;
  const got = /^Bearer\s+(\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  const a = createHash("sha256").update(got).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
