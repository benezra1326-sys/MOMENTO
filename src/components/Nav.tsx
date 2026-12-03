"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUnread } from "./UnreadProvider";
import { Bell, CalendarHeart, CalendarDays, Compass, Home, Plus, User } from "lucide-react";
import { useT } from "./I18nProvider";

type Item = { href: string; label: string; icon: typeof Home; match: (p: string) => boolean; primary?: boolean };

const explorer: Item = { href: "/explorer", label: "Explorer", icon: Compass, match: (p: string) => p.startsWith("/explorer") };
const dispos: Item = { href: "/dispos", label: "Dispos", icon: CalendarHeart, match: (p: string) => p.startsWith("/dispos") };

// Feed (les invitations) / Dispos (qui est libre) / Créer / Activité (agenda) / Profil.
const items: Item[] = [
  { href: "/", label: "Feed", icon: Home, match: (p: string) => p === "/" },
  dispos,
  { href: "/creer", label: "Créer", icon: Plus, match: (p: string) => p === "/creer" || p === "/moments/nouveau", primary: true },
  { href: "/activite", label: "Activité", icon: CalendarDays, match: (p: string) => p.startsWith("/activite") || p.startsWith("/invitations") || p.startsWith("/notifications") },
  { href: "/moi", label: "Profil", icon: User, match: (p: string) => p.startsWith("/moi") || p.startsWith("/u/") },
];
const PRIVATE = ["/dispos", "/creer", "/activite", "/moi"];

export function BottomNav({ signedIn, unread: initialUnread }: { signedIn: boolean; unread: number }) {
  const unread = useUnread(initialUnread);
  const path = usePathname();
  const t = useT();
  return (
    <nav
      aria-label={t("Navigation principale")}
      className="fixed inset-x-0 bottom-0 z-40 bg-[#170f1f]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-[1fr_1fr_auto_1fr_1fr] px-1">
        {items.map(({ href, label, icon: Icon, match, primary }) => {
          const active = match(path);
          const target = !signedIn && PRIVATE.includes(href) ? `/connexion?suite=${encodeURIComponent(href)}` : href;
          return (
            <li key={href}>
              <Link
                href={target}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-16 ${primary ? "px-1.5" : ""} flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active && !primary ? "text-ink" : "text-muted"}`}
              >
                {primary ? (
                  <span aria-hidden className="-mt-2 inline-flex h-10 items-center justify-center gap-0.5 rounded-2xl bg-cream px-2.5 font-display text-[14px] text-night shadow-[0_4px_0_var(--color-coral)] -rotate-3">
                    <Icon size={18} strokeWidth={3} aria-hidden /> Moment
                  </span>
                ) : (
                  <Icon size={22} strokeWidth={active ? 2.4 : 1.9} />
                )}
                <span className={primary ? "sr-only" : ""}>{primary ? t("Créer un Moment") : t(label)}</span>
                {href === "/activite" && unread > 0 && <span className="absolute right-[30%] top-3 h-2 w-2 rounded-full bg-coral" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SideNav({ signedIn, unread: initialUnread }: { signedIn: boolean; unread: number }) {
  const unread = useUnread(initialUnread);
  const path = usePathname();
  const t = useT();
  const base = items.filter((i) => !i.primary);
  const list = [base[0], base[1], explorer, base[2], base[3], { href: "/notifications", label: "Notifications", icon: Bell, match: (p: string) => p.startsWith("/notifications") }];
  const tint: Record<string, string> = { "/": "bg-coral", "/dispos": "bg-lilac", "/explorer": "bg-paper", "/activite": "bg-primary", "/moi": "bg-paper-2", "/notifications": "bg-coral" };
  return (
    <nav aria-label={t("Navigation principale")} className="space-y-1.5">
      <Link
        href={signedIn ? "/creer" : "/connexion?suite=/creer"}
        className="mb-7 flex h-14 -rotate-2 items-center justify-center gap-1.5 rounded-2xl bg-cream font-display text-lg text-night shadow-[0_5px_0_var(--color-coral)] transition-transform hover:-rotate-1 active:translate-y-1 active:shadow-[0_1px_0_var(--color-coral)]"
      >
        <Plus size={20} strokeWidth={3} aria-hidden /> {t("Créer un Moment")}
      </Link>
      {list.map(({ href, label, icon: Icon, match }) => {
        const active = match(path);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center gap-3 rounded-2xl p-1.5 pr-3 text-[15px] font-bold transition-colors ${active ? "bg-paper text-night" : "text-ink-2 hover:bg-surface hover:text-ink"}`}
          >
            <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition-transform group-hover:-rotate-6 ${active ? `${tint[href] ?? "bg-coral"} text-night -rotate-6` : "bg-surface-2 text-ink"}`} aria-hidden>
              <Icon size={18} strokeWidth={2.2} />
            </span>
            {t(label)}
            {href === "/notifications" && unread > 0 && (
              <span className={`ml-auto rounded-full px-2 text-xs font-bold ${active ? "bg-night text-cream" : "bg-coral text-night"}`}>{unread}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
