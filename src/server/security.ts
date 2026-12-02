import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * Sécurité transverse :
 * - limite de requêtes par adresse IP (et par compte visé) sur les routes sensibles ;
 * - journal des activités suspectes (table AuditEvent + journaux Vercel, préfixe [securite]).
 *
 * Les compteurs vivent dans AuditEvent (targetType « rl:<seau> », targetId = empreinte sha256),
 * donc aucune adresse IP ni e-mail n'est stocké en clair. Requêtes séquentielles uniquement :
 * la base de production n'accepte qu'une connexion par fonction.
 */

const SYSTEM_ACTOR = "system";

export async function clientIp(): Promise<string> {
  try {
    const h = await headers();
    // Sur Vercel, x-real-ip et le premier x-forwarded-for sont posés par la plateforme (non falsifiables).
    return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "inconnue";
  } catch {
    return "inconnue";
  }
}

export function fingerprint(value: string): string {
  return createHash("sha256").update(`upclose:${value.toLowerCase()}`).digest("hex").slice(0, 40);
}

/** Règles : nombre maximal d'événements par fenêtre glissante. */
export const RATE_RULES = {
  "login-ip": { max: 20, windowMs: 15 * 60_000 },
  "login-account": { max: 8, windowMs: 15 * 60_000 },
  signup: { max: 6, windowMs: 3600_000 },
  "password-forgot": { max: 6, windowMs: 3600_000 },
  "password-reset": { max: 12, windowMs: 3600_000 },
  "email-confirm": { max: 20, windowMs: 3600_000 },
  "phone-start": { max: 6, windowMs: 3600_000 },
  "phone-verify": { max: 12, windowMs: 15 * 60_000 },
  "demo-login": { max: 20, windowMs: 3600_000 },
} as const;

export type RateBucket = keyof typeof RATE_RULES;

const RATE_MESSAGE = "Trop de tentatives. Patiente quelques minutes avant de réessayer.";

async function countRecent(bucket: RateBucket, key: string) {
  const rule = RATE_RULES[bucket];
  return prisma.auditEvent.count({
    where: { targetType: `rl:${bucket}`, targetId: fingerprint(key), createdAt: { gt: new Date(Date.now() - rule.windowMs) } },
  });
}

/** Uniquement pour la suite de tests (jamais en production). */
function rateLimitsOff() {
  return process.env.NODE_ENV !== "production" && process.env.RATE_LIMIT_DISABLED === "true";
}

async function record(bucket: RateBucket, key: string, note = "") {
  if (rateLimitsOff()) return;
  await prisma.auditEvent.create({
    data: { actorId: SYSTEM_ACTOR, action: `ratelimit.${bucket}`, targetType: `rl:${bucket}`, targetId: fingerprint(key), note: note.slice(0, 300) },
  });
}

/** Refuse si la limite est déjà atteinte (sans compter cette tentative). */
export async function assertUnderLimit(bucket: RateBucket, key: string) {
  if (rateLimitsOff()) return;
  if ((await countRecent(bucket, key)) >= RATE_RULES[bucket].max) {
    await logSecurityEvent("rate_limited", { bucket });
    throw new AppError("RATE_LIMITED", RATE_MESSAGE);
  }
}

/** Compte une tentative (réussie ou non selon la règle) puis refuse au-delà de la limite. */
export async function hitLimit(bucket: RateBucket, key: string) {
  await assertUnderLimit(bucket, key);
  await record(bucket, key);
}

/** Enregistre un échec (ex. mauvais mot de passe) dans le compteur du seau. */
export async function recordFailure(bucket: RateBucket, key: string, note = "") {
  await record(bucket, key, note);
}

/** Limite par adresse IP de la requête en cours. */
export async function limitByIp(bucket: RateBucket) {
  await hitLimit(bucket, `ip:${await clientIp()}`);
}

export type SecurityEvent =
  | "login_failed"
  | "login_demo_blocked"
  | "rate_limited"
  | "origin_refused"
  | "admin_denied"
  | "token_invalid"
  | "payment_simulation_denied"
  | "webhook_signature_invalid";

/**
 * Journal des activités suspectes. Toujours dans les journaux Vercel ; en base (AuditEvent,
 * action « security.<type> ») pour pouvoir les consulter et les compter. Ne jette jamais.
 */
export async function logSecurityEvent(type: SecurityEvent, info: Record<string, string | number | undefined> = {}) {
  const ip = await clientIp();
  const details = Object.entries(info)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${String(v).slice(0, 80)}`)
    .join(" ");
  console.warn(`[securite] ${type} ip=${fingerprint(ip).slice(0, 12)} ${details}`);
  try {
    await prisma.auditEvent.create({
      data: { actorId: String(info.userId ?? SYSTEM_ACTOR), action: `security.${type}`, targetType: "security", targetId: fingerprint(`ip:${ip}`), note: details.slice(0, 300) },
    });
  } catch {
    // Le journal ne doit jamais faire échouer la requête.
  }
}
