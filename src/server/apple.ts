/**
 * « Se connecter avec Apple » depuis l'app iPhone (expo-apple-authentication).
 * L'app envoie le jeton d'identité signé par Apple ; on vérifie sa signature avec les clés publiques
 * d'Apple, l'émetteur, l'audience (identifiant de l'app), l'expiration et le nonce.
 */
import { createHash, createPublicKey, verify, type JsonWebKey } from "node:crypto";
import { AppError } from "@/lib/errors";
import { upsertOAuthUser } from "./oauth";

const ISSUER = "https://appleid.apple.com";
const KEYS_URL = "https://appleid.apple.com/auth/keys";

/** Identifiants d'app acceptés : l'app Upclose, et Expo Go pendant les essais. */
export function appleAudiences(): string[] {
  return (process.env.APPLE_BUNDLE_IDS ?? "world.upclose.app,host.exp.Exponent")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

type AppleJwk = JsonWebKey & { kid: string };
let cache: { keys: AppleJwk[]; at: number } | null = null;

async function appleKeys(force = false): Promise<AppleJwk[]> {
  if (!force && cache && Date.now() - cache.at < 3600_000) return cache.keys;
  const res = await fetch(KEYS_URL, { cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { keys?: AppleJwk[] };
  if (!res.ok || !body.keys?.length) throw new AppError("INTERNAL", "Apple est injoignable. Réessaie.");
  cache = { keys: body.keys, at: Date.now() };
  return body.keys;
}

function decodePart(part: string) {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

export type AppleClaims = { sub: string; email?: string; email_verified?: boolean | string; nonce?: string; aud: string; iss: string; exp: number };

/** Vérifie le jeton d'identité Apple et renvoie ses informations. `getKeys` sert aux tests. */
export async function verifyAppleToken(
  token: string,
  rawNonce: string | null,
  getKeys: (force?: boolean) => Promise<AppleJwk[]> = appleKeys,
): Promise<AppleClaims> {
  const invalid = () => new AppError("UNAUTHENTICATED", "Connexion Apple invalide. Réessaie.");
  const parts = token.split(".");
  if (parts.length !== 3) throw invalid();
  let header: Record<string, unknown>;
  let claims: AppleClaims;
  try {
    header = decodePart(parts[0]);
    claims = decodePart(parts[1]) as unknown as AppleClaims;
  } catch {
    throw invalid();
  }
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw invalid();
  let jwk = (await getKeys()).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await getKeys(true)).find((k) => k.kid === header.kid); // clés renouvelées par Apple
  if (!jwk) throw invalid();
  const { kid: _kid, ...keyData } = jwk;
  void _kid;
  const ok = verify(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    createPublicKey({ key: keyData, format: "jwk" }),
    Buffer.from(parts[2], "base64url"),
  );
  if (!ok) throw invalid();
  if (claims.iss !== ISSUER || !appleAudiences().includes(claims.aud)) throw invalid();
  if (typeof claims.exp !== "number" || claims.exp * 1000 < Date.now()) throw invalid();
  if (!claims.sub) throw invalid();
  // L'app envoie à Apple le sha256 du nonce ; Apple le recopie dans le jeton. On compare avec le nonce brut.
  if (rawNonce !== null) {
    const expected = createHash("sha256").update(rawNonce).digest("hex");
    if (claims.nonce !== expected) throw invalid();
  }
  return claims;
}

/** Connexion Apple : vérifie le jeton puis trouve ou crée le compte. */
export async function appleSignIn(input: unknown) {
  const body = (input ?? {}) as { identityToken?: unknown; nonce?: unknown; name?: unknown };
  const token = typeof body.identityToken === "string" && body.identityToken.length < 5000 ? body.identityToken : "";
  const nonce = typeof body.nonce === "string" && body.nonce.length >= 16 && body.nonce.length <= 128 ? body.nonce : "";
  if (!token || !nonce) throw new AppError("VALIDATION", "Connexion Apple incomplète.");
  const claims = await verifyAppleToken(token, nonce);
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 50) : undefined;
  return upsertOAuthUser("apple", {
    id: claims.sub,
    email: (claims.email ?? "").toLowerCase(),
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    name: name || undefined,
  });
}
