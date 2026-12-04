/**
 * Connexion Google / Facebook / Apple dans les apps.
 *
 * Google et Facebook : le navigateur système ouvre la page de connexion du site, qui renvoie vers l'app
 * avec un code à usage unique ; l'app l'échange avec son « verifier » PKCE contre un jeton de session.
 * Apple (iPhone) : connexion native, le jeton d'identité signé par Apple est vérifié par le serveur.
 */
import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import * as AppleAuthentication from "expo-apple-authentication";
import { api, ApiError } from "./api";
import { API_URL } from "./config";

export type SessionReply = { sessionToken?: string; isNew?: boolean };

const MESSAGES: Record<string, string> = {
  google_indisponible: "La connexion Google n'est pas encore active.",
  facebook_indisponible: "La connexion Facebook n'est pas encore active.",
  google_annule: "Connexion Google annulée.",
  facebook_annule: "Connexion Facebook annulée.",
  facebook_sans_email: "Ton compte Facebook ne partage pas d'adresse e-mail. Utilise ton e-mail pour continuer.",
  suspendu: "Ce compte est suspendu.",
  adresse_indisponible: "Cette adresse est déjà utilisée par un autre compte. Connecte-toi avec ton e-mail.",
};

function base64url(b64: string) {
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomString(bytes = 32) {
  const raw = Crypto.getRandomBytes(bytes);
  let bin = "";
  raw.forEach((b) => (bin += String.fromCharCode(b)));
  return base64url(globalThis.btoa(bin));
}

function param(url: string, name: string) {
  const m = new RegExp(`[?&#]${name}=([^&#]+)`).exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Connexion Google ou Facebook. Renvoie null si la personne a fermé la fenêtre. */
export async function signInWithProvider(provider: "google" | "facebook"): Promise<SessionReply | null> {
  const verifier = randomString(32);
  const challenge = base64url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }),
  );
  const redirect = Linking.createURL("auth");
  const start = `${API_URL}/api/auth/${provider}?${new URLSearchParams({ app_redirect: redirect, app_challenge: challenge })}`;
  const result = await WebBrowser.openAuthSessionAsync(start, redirect, { preferEphemeralSession: false });
  if (result.type !== "success") return null;
  const error = param(result.url, "erreur");
  if (error) throw new ApiError(error, MESSAGES[error] ?? "La connexion a échoué. Réessaie.", 401);
  const code = param(result.url, "code");
  if (!code) throw new ApiError("google_echec", "La connexion a échoué. Réessaie.", 401);
  const reply = await api<SessionReply>("/api/auth/mobile/exchange", { body: { code, verifier } });
  return { ...reply, isNew: param(result.url, "nouveau") === "1" };
}

export async function appleAvailable() {
  return Platform.OS === "ios" && (await AppleAuthentication.isAvailableAsync().catch(() => false));
}

/** « Se connecter avec Apple » (iPhone). Renvoie null si la personne annule. */
export async function signInWithApple(): Promise<SessionReply | null> {
  const nonce = randomString(24);
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return null;
    throw e;
  }
  if (!credential.identityToken) throw new ApiError("apple", "Apple n'a pas confirmé la connexion. Réessaie.", 401);
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(" ");
  return api<SessionReply>("/api/auth/apple", { body: { identityToken: credential.identityToken, nonce, name: name || undefined } });
}
