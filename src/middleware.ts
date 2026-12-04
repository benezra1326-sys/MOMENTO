import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, LOCALE_HEADER, localeFromHost } from "@/lib/i18n/core";

import { isPublicPath } from "@/lib/public-paths";

const SESSION_COOKIE = "momento_session";

/**
 * 1. Lien de partage dans une langue : …?lang=en (ou fr). La langue est mémorisée en cookie, puis le
 *    paramètre est retiré de l'URL. Sans ce lien, la langue suit celle du navigateur.
 * 2. Sans session, toute page hors connexion/inscription renvoie vers la connexion.
 *    (Contrôle rapide sur la présence du cookie ; la session est vérifiée côté serveur dans le layout et les routes API.)
 */
/** Adresse du back-office (admin.upclose.world) : toutes ses pages vivent sous /bo. */
function isAdminHost(host: string | null) {
  return !!host && /^admin\./i.test(host);
}

/** Première source d'arrivée (lien de pub ou de post : ?utm_source=…&utm_campaign=… ou ?ref=…), gardée 60 jours. */
const SOURCE_COOKIE = "upclose_src";
function rememberSource(req: NextRequest, res: NextResponse) {
  const p = req.nextUrl.searchParams;
  const src = p.get("utm_source") ?? p.get("ref");
  if (!src || req.cookies.get(SOURCE_COOKIE)) return res;
  const clean = (v: string | null) => (v ?? "").toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 40);
  const value = [clean(src), clean(p.get("utm_medium")), clean(p.get("utm_campaign"))].join("|");
  res.cookies.set(SOURCE_COOKIE, value, { path: "/", maxAge: 60 * 60 * 24 * 60, sameSite: "lax", httpOnly: true });
  return res;
}

export function middleware(req: NextRequest) {
  const url = req.nextUrl;
  if (isAdminHost(req.headers.get("host"))) {
    const target = url.pathname === "/" ? "/bo" : url.pathname.startsWith("/bo") ? url.pathname : `/bo${url.pathname}`;
    const headers = new Headers(req.headers);
    headers.set("x-pathname", target);
    if (target === url.pathname) return NextResponse.next({ request: { headers } });
    const dest = url.clone();
    dest.pathname = target;
    return NextResponse.rewrite(dest, { request: { headers } });
  }
  const lang = url.searchParams.get("lang");
  // Adresse de démo dédiée (ex. upclose-en.vercel.app) : toujours dans cette langue, sans cookie.
  const hostLocale = localeFromHost(req.headers.get("host"));
  const linkLocale = isLocale(lang) ? lang : null;
  const remember = (res: NextResponse) => {
    if (linkLocale) res.cookies.set(LOCALE_COOKIE, linkLocale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    else if (lang === "auto") res.cookies.delete(LOCALE_COOKIE);
    return res;
  };

  // Le back-office (/bo) a sa propre connexion (identifiant + mot de passe), sans session de l'app.
  if (!isPublicPath(url.pathname) && !/^\/bo(\/|$)/.test(url.pathname) && !req.cookies.get(SESSION_COOKIE)) {
    const login = url.clone();
    login.pathname = "/connexion";
    const rest = new URLSearchParams(url.search);
    rest.delete("lang");
    const back = url.pathname + (rest.size ? `?${rest}` : "");
    login.search = url.pathname === "/" ? "" : `?suite=${encodeURIComponent(back)}`;
    return rememberSource(req, remember(NextResponse.redirect(login)));
  }

  // La langue choisie s'applique dès cette page (en-tête) et aux suivantes (cookie).
  const headers = new Headers(req.headers);
  headers.set("x-pathname", url.pathname);
  const forced = hostLocale ?? linkLocale;
  if (forced) headers.set(LOCALE_HEADER, forced);
  else headers.delete(LOCALE_HEADER);
  return rememberSource(req, remember(NextResponse.next({ request: { headers } })));
}

export const config = { matcher: ["/((?!api|_next|demo|uploads|favicon.ico|.*\\.(?:png|jpg|webp|svg|mp4|ico|webmanifest)$).*)"] };
