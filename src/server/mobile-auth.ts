/**
 * Connexion Google / Facebook depuis les apps natives.
 *
 * L'app ouvre /api/auth/<fournisseur>?app_redirect=<adresse de l'app>&app_challenge=<S256> dans le
 * navigateur système. Au retour du fournisseur, le serveur ne pose pas de cookie : il renvoie vers l'app
 * avec un code à usage unique, valable 2 minutes et lié au « challenge » PKCE de l'app. L'app échange
 * ensuite ce code et son « verifier » contre un jeton de session (POST /api/auth/mobile/exchange).
 * Une autre app qui intercepterait l'adresse de retour ne peut donc rien faire du code.
 */
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";

const HANDOFF_SECONDS = 120;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;
const CODE_RE = /^[A-Za-z0-9_-]{43}$/;

/** Adresses de retour acceptées : le schéma de l'app (upclose://) et Expo Go (exp://, exps://). */
export function safeAppRedirect(value: string | null | undefined): string | null {
  if (!value || value.length > 500) return null;
  return /^(upclose|exp|exps):\/\/[^\s]*$/.test(value) ? value : null;
}

export function safeChallenge(value: string | null | undefined): string | null {
  return value && CHALLENGE_RE.test(value) ? value : null;
}

/** Ajoute des paramètres à l'adresse de l'app (qui peut déjà en contenir, comme celles d'Expo Go). */
export function appUrl(redirect: string, params: Record<string, string>) {
  const q = new URLSearchParams(params).toString();
  return `${redirect}${redirect.includes("?") ? "&" : "?"}${q}`;
}

/** Redirection vers l'app (NextResponse.redirect refuse les schémas non http). */
export function redirectToApp(redirect: string, params: Record<string, string>) {
  return new NextResponse(null, { status: 302, headers: { location: appUrl(redirect, params), "cache-control": "no-store" } });
}

/** Mémorise l'adresse de retour et le challenge de l'app pendant l'aller-retour chez le fournisseur. */
export function rememberApp(req: Request, res: NextResponse, path: string) {
  const url = new URL(req.url);
  const redirect = safeAppRedirect(url.searchParams.get("app_redirect"));
  const challenge = safeChallenge(url.searchParams.get("app_challenge"));
  if (!redirect || !challenge) {
    // Connexion depuis le site : on oublie un éventuel essai précédent depuis l'app.
    for (const c of ["app_redirect", "app_challenge"]) res.cookies.set(c, "", { path, maxAge: 0 });
    return;
  }
  const opts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path, maxAge: 600 };
  res.cookies.set("app_redirect", redirect, opts);
  res.cookies.set("app_challenge", challenge, opts);
}

// Préfixe « h_ » : un identifiant de session normal est un sha256 en hexadécimal, sans « _ ».
// Un code de passage ne peut donc jamais servir directement de jeton de session.
function handoffId(code: string, challenge: string) {
  return `h_${createHash("sha256").update(`${code}.${challenge}`).digest("hex")}`;
}

/** Crée le code à usage unique remis à l'app. */
export async function createHandoff(userId: string, challenge: string) {
  const code = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: { id: handoffId(code, challenge), userId, expiresAt: new Date(Date.now() + HANDOFF_SECONDS * 1000) },
  });
  return code;
}

/** Échange code + verifier contre une vraie session (jeton renvoyé à l'app). */
export async function exchangeHandoff(input: unknown) {
  const body = (input ?? {}) as { code?: unknown; verifier?: unknown };
  const code = typeof body.code === "string" ? body.code : "";
  const verifier = typeof body.verifier === "string" ? body.verifier : "";
  if (!CODE_RE.test(code) || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) {
    throw new AppError("VALIDATION", "Code de connexion invalide.");
  }
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const id = handoffId(code, challenge);
  const row = await prisma.session.findUnique({ where: { id }, include: { user: { select: { status: true } } } });
  // Usage unique : la ligne est supprimée avant toute autre chose.
  const { count } = await prisma.session.deleteMany({ where: { id } });
  if (!row || count === 0 || row.expiresAt < new Date()) {
    throw new AppError("UNAUTHENTICATED", "Ce lien de connexion a expiré. Réessaie.");
  }
  if (row.user.status === "SUSPENDED") throw new AppError("ACCOUNT_SUSPENDED", "Ce compte est suspendu.");
  if (row.user.status !== "ACTIVE") throw new AppError("UNAUTHENTICATED", "Ce compte n'est plus disponible.");
  return createSession(row.userId);
}
