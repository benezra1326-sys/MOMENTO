import Link from "next/link";
import { Crown, Gem } from "lucide-react";
import { tierOf } from "@/lib/premium";
import { emailVerificationRequired, isMember, type Viewer } from "@/lib/auth";
import { demoLabelsVisible, isDemoMode } from "@/lib/env";
import { Avatar } from "./Avatar";
import { VerifyEmailBanner } from "./AccountEmail";
import { Logo } from "./Logo";
import { BottomNav, SideNav } from "./Nav";
import { UnreadBell, UnreadProvider } from "./UnreadProvider";
import { getT } from "@/lib/i18n/server";

export async function AppShell({ viewer, unread, children }: { viewer: Viewer | null; unread: number; children: React.ReactNode }) {
  const demo = isDemoMode();
  const t = await getT();
  const tier = tierOf(viewer);
  // Accès aux offres toujours visible : « Black » pour les membres gratuits ou Upclose+, couronne pour les membres Black.
  const offerLink = (cls: string) => (
    <Link
      href="/premium"
      className={`${cls} inline-flex items-center gap-1.5 rounded-xl border text-[13px] font-semibold ${tier === "black" ? "border-[#d4af6a]/60 text-[#e2c486]" : "border-[#d4af6a]/50 bg-black text-[#e2c486] hover:border-[#d4af6a]"}`}
      aria-label={tier === "free" ? t("Voir les offres Upclose+ et Black") : t("Mon abonnement")}
    >
      {tier === "black" ? <Crown size={14} aria-hidden /> : <Gem size={14} aria-hidden />}
      {tier === "black" ? "Black" : tier === "plus" ? t("Passer à Black") : t("Offres")}
    </Link>
  );
  if (viewer && !isMember(viewer)) {
    // Liste d'attente : rien d'autre que la demande d'entrée, sans navigation dans l'app.
    return (
      <div className="min-h-dvh">
        <header className="flex h-16 items-center justify-center border-b border-border/70 bg-bg/85 px-4 sm:px-6">
          <Logo />
        </header>
        <main id="contenu" className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
      </div>
    );
  }
  if (!viewer) {
    // Non connecté : seulement les pages de connexion et d'inscription, sans navigation dans l'app.
    return (
      <div className="min-h-dvh">
        <header className="flex h-16 items-center justify-between border-b border-border/70 bg-bg/85 px-4 sm:px-6">
          <Link href="/" aria-label={t("Upclose, accueil")}><Logo animated /></Link>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <Link href="/connexion" className="rounded-full px-3 py-2 text-ink-2 hover:text-ink">{t("Se connecter")}</Link>
            <Link href="/inscription" className="btn-primary !min-h-9 !px-4 !py-1.5">{t("Rejoindre")}</Link>
          </nav>
        </header>
        {demo && (
          <div className="border-b border-lilac/20 bg-lilac/10 px-4 py-2 text-center text-[13px] text-ink-2">
            {t("Version de démonstration : les profils et Moments marqués « Exemple » sont fictifs.")}
          </div>
        )}
        <main id="contenu" className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10">
          {children}
        </main>
      </div>
    );
  }
  return (
    <UnreadProvider initial={unread} enabled={!!viewer}>
    <div className="min-h-dvh lg:flex">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-night">
        {t("Aller au contenu")}
      </a>

      {/* Barre latérale (ordinateur) */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-[#170f1f] px-5 py-7 lg:flex">
        <Link href="/" className="mb-8 px-2"><Logo height={34} animated /></Link>
        <SideNav signedIn={!!viewer} unread={unread} />
        <div className="mt-auto space-y-3">
          <p className="px-2 font-display text-[15px] leading-tight text-muted">Life looks better <span className="text-coral">up close.</span></p>
          {viewer && offerLink("h-9 w-full justify-center px-3")}
          {viewer ? (
            <Link href="/moi" className="flex items-center gap-3 rounded-2xl bg-surface p-2.5 hover:bg-surface-2">
              <Avatar person={viewer} size="md" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{viewer.name}</span>
                <span className="block truncate text-xs text-muted">@{viewer.username}</span>
              </span>
            </Link>
          ) : (
            <div className="space-y-2">
              <Link href="/connexion" className="btn-ink w-full">{t("Se connecter")}</Link>
              <Link href="/inscription" className="btn-secondary w-full">{t("Demander une invitation")}</Link>
            </div>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* En-tête (mobile et tablette) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.08] bg-bg/70 px-4 shadow-[inset_0_-1px_0_rgb(255_255_255/0.03)] backdrop-blur-2xl backdrop-saturate-150 lg:hidden">
          <Link href="/" aria-label={t("Upclose, accueil")}><Logo animated /></Link>
          <div className="flex items-center gap-1">
            {viewer && offerLink("h-8 px-3")}
            {viewer ? (
              <Link href="/notifications" className="relative inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
                <UnreadBell fallback={unread} />
              </Link>
            ) : (
              <Link href="/connexion" className="btn-ink !min-h-9 !px-4 text-sm">{t("Se connecter")}</Link>
            )}
          </div>
        </header>

        {demo && demoLabelsVisible && (
          <div className="border-b border-lilac/20 bg-lilac/10 px-4 py-2 text-center text-[13px] text-ink-2">
            {t("Version de démonstration : les profils et Moments marqués « Exemple » sont fictifs.")}
          </div>
        )}

        {viewer && !viewer.isDemo && !viewer.emailVerifiedAt && emailVerificationRequired() && <VerifyEmailBanner required />}

        <main id="contenu" className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 sm:px-6 lg:px-10 lg:pb-16 lg:pt-8">
          {children}
        </main>
      </div>

      <BottomNav signedIn={!!viewer} unread={unread} />
    </div>
    </UnreadProvider>
  );
}
