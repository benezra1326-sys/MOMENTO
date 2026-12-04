import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isPublicPath, isWaitlistPath } from "@/lib/public-paths";
import { INVITE_COOKIE } from "@/lib/invite-cookie";
import { redeemInvitation } from "@/server/invitations";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import { getViewerSafe, isMember, type Viewer } from "@/lib/auth";
import { unreadCount } from "@/server/notifications";
import { AppShell } from "@/components/AppShell";
import { Suspense } from "react";
import { QueryNotice } from "@/components/QueryNotice";
import { productConfig } from "@/config/product";
import { I18nProvider } from "@/components/I18nProvider";
import { getLocale, getT } from "@/lib/i18n/server";
import { blackThemeOn } from "@/lib/theme";

/** Adresse publique canonique (liens de partage, image de partage). */
const SITE_URL = (process.env.APP_URL || "https://upclose.world").replace(/\/$/, "");

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  const black = await blackThemeOn(await getViewerSafe()).catch(() => false);
  const title = t("Upclose — Life looks better up close.");
  const description = t("Découvre un Moment près de toi, demande à le rejoindre ou crée le tien, puis rencontre les participants en vrai.");
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: "%s · Upclose" },
    description,
    applicationName: productConfig.appName,
    appleWebApp: { title: productConfig.appName },
    openGraph: { type: "website", siteName: productConfig.appName, title, description, url: SITE_URL },
    twitter: { card: "summary_large_image", title, description },
    // Membre Black avec le thème noir : icône noir et or.
    ...(black ? { icons: { icon: "/brand/favicon-black-32.png", apple: "/brand/apple-icon-black.png" } } : {}),
  };
}

export async function generateViewport(): Promise<Viewport> {
  const black = await blackThemeOn(await getViewerSafe()).catch(() => false);
  return { width: "device-width", initialScale: 1, themeColor: black ? "#000000" : "#1D1626", viewportFit: "cover" };
}

/**
 * Lancement sur invitation : un compte en liste d'attente n'a accès qu'à sa demande d'entrée (/attente).
 * Un lien d'invitation ouvert avant l'inscription (cookie) fait entrer la personne dès sa première page.
 */
async function waitlistGate(viewer: Viewer | null, path: string): Promise<Viewer | null> {
  if (!viewer || isMember(viewer)) return viewer;
  const code = (await cookies()).get(INVITE_COOKIE)?.value;
  if (code) {
    const res = await redeemInvitation(viewer.id, code).catch(() => ({ ok: false }));
    if (res.ok) return { ...viewer, accessStatus: "MEMBER" };
  }
  if (!isWaitlistPath(path)) redirect("/attente");
  return viewer;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/";
  // Back-office (admin.upclose.world ou /bo) : sa propre mise en page, ses propres contrôles d'accès.
  if (path === "/bo" || path.startsWith("/bo/")) {
    const locale = await getLocale();
    return (
      <html lang={locale}>
        <body className="antialiased">
          <I18nProvider locale={locale} grammar={null}>{children}</I18nProvider>
        </body>
      </html>
    );
  }
  const viewer = await waitlistGate(await getViewerSafe(), path);
  // Session absente ou expirée : seules les pages de connexion et d'inscription sont visibles.
  if (!viewer && !isPublicPath(path)) redirect(path === "/" ? "/connexion" : `/connexion?suite=${encodeURIComponent(path)}`);
  const unread = viewer ? await unreadCount(viewer.id).catch(() => 0) : 0;
  const locale = await getLocale();
  const black = await blackThemeOn(viewer);
  const light = !black && (await cookies()).get("upclose_theme")?.value === "clair";
  return (
    <html lang={locale} data-theme={black ? "black" : light ? "light" : undefined}>
      <body className="antialiased">
        <I18nProvider locale={locale} grammar={viewer?.grammar ?? null}>
          <AppShell viewer={viewer} unread={unread}>
            <Suspense fallback={null}><QueryNotice /></Suspense>
            {children}
          </AppShell>
        </I18nProvider>
      </body>
    </html>
  );
}
