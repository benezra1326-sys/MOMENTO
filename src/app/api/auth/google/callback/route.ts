import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { exchangeCode, googleEnabled, upsertGoogleUser } from "@/server/google";
import { safeNext } from "@/server/oauth";
import { createHandoff, redirectToApp, safeAppRedirect, safeChallenge } from "@/server/mobile-auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const state = jar.get("g_state")?.value;
  const verifier = jar.get("g_verifier")?.value;
  const next = safeNext(jar.get("g_next")?.value);
  // Connexion lancée depuis les apps natives : retour vers l'app avec un code à usage unique.
  const appRedirect = safeAppRedirect(jar.get("app_redirect")?.value);
  const appChallenge = safeChallenge(jar.get("app_challenge")?.value);
  const fromApp = !!(appRedirect && appChallenge);
  const clear = (res: NextResponse) => {
    for (const c of ["g_state", "g_verifier", "g_next", "app_redirect", "app_challenge"]) res.cookies.set(c, "", { path: "/api/auth/google", maxAge: 0 });
    return res;
  };
  const fail = (code: string) =>
    clear(fromApp ? redirectToApp(appRedirect!, { erreur: code }) : NextResponse.redirect(new URL(`/connexion?erreur=${code}`, url)));

  if (!googleEnabled()) return fail("google_indisponible");
  if (url.searchParams.get("error")) return fail("google_annule");
  const code = url.searchParams.get("code");
  if (!code || !state || !verifier || url.searchParams.get("state") !== state) return fail("google_etat");

  try {
    const profile = await exchangeCode(req, code, verifier);
    const user = await upsertGoogleUser(profile);
    if (fromApp) {
      const handoff = await createHandoff(user.id, appChallenge!);
      return clear(redirectToApp(appRedirect!, { code: handoff, ...(user.isNew ? { nouveau: "1" } : {}) }));
    }
    await createSession(user.id);
    const dest = user.isNew ? (next ? `/bienvenue?suite=${encodeURIComponent(next)}` : "/bienvenue") : (next ?? "/");
    return clear(NextResponse.redirect(new URL(dest, url)));
  } catch (e) {
    console.error("[google] échec de connexion", e instanceof AppError ? e.message : e);
    return fail(e instanceof AppError && e.code === "ACCOUNT_SUSPENDED" ? "suspendu" : e instanceof AppError && e.code === "CONFLICT" ? "adresse_indisponible" : "google_echec");
  }
}
