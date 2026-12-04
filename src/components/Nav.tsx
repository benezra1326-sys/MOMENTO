"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUnread } from "./UnreadProvider";
import { Bell, CalendarHeart, CalendarDays, Compass, Home, Plus, User } from "lucide-react";
import { useT } from "./I18nProvider";
import { Picto } from "./Picto";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Item = { href: string; label: string; icon: typeof Home; picto: string; match: (p: string) => boolean; primary?: boolean };

const explorer: Item = { href: "/explorer", label: "Explorer", icon: Compass, picto: "compass", match: (p: string) => p.startsWith("/explorer") };
const dispos: Item = { href: "/dispos", label: "Dispos", icon: CalendarHeart, picto: "day", match: (p: string) => p.startsWith("/dispos") };

// Feed (les invitations) / Dispos (qui est libre) / Créer / Activité (agenda) / Profil.
const items: Item[] = [
  { href: "/", label: "Feed", icon: Home, picto: "home", match: (p: string) => p === "/" },
  dispos,
  { href: "/creer", label: "Créer", icon: Plus, picto: "date", match: (p: string) => p === "/creer" || p === "/moments/nouveau", primary: true },
  { href: "/activite", label: "Activité", icon: CalendarDays, picto: "ticket", match: (p: string) => p.startsWith("/activite") || p.startsWith("/invitations") || p.startsWith("/notifications") },
  { href: "/moi", label: "Profil", icon: User, picto: "profile", match: (p: string) => p.startsWith("/moi") || p.startsWith("/u/") },
];
const PRIVATE = ["/dispos", "/creer", "/activite", "/moi"];

export function BottomNav({ signedIn, unread: initialUnread }: { signedIn: boolean; unread: number }) {
  const unread = useUnread(initialUnread);
  const path = usePathname();
  const t = useT();
  const ul = useRef<HTMLUListElement>(null);
  const [lens, setLens] = useState<{ x: number; w: number } | null>(null);
  const [mini, setMini] = useState(false);
  const activeIndex = items.findIndex((i) => !i.primary && i.match(path));

  // La bulle de verre se pose sous l'onglet actif (seule elle bouge : le contenu ne glisse pas).
  useLayoutEffect(() => {
    const measure = () => {
      const li = ul.current?.querySelectorAll("li")[activeIndex] as HTMLElement | undefined;
      setLens(li ? { x: li.offsetLeft, w: li.offsetWidth } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (ul.current) ro.observe(ul.current);
    return () => ro.disconnect();
  }, [activeIndex, mini]);

  // En descendant dans une page, la barre se réduit à l'onglet actif et au +. Elle revient dès qu'on remonte.
  useEffect(() => {
    setMini(false);
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y > 120 && y > last + 6) setMini(true);
      else if (y < last - 6 || y < 60) setMini(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [path]);

  return (
    <nav
      aria-label={t("Navigation principale")}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3.5 pb-[calc(env(safe-area-inset-bottom)+12px)] lg:hidden"
    >
      <ul
        ref={ul}
        className={`glass-bar pointer-events-auto relative flex h-[66px] items-center justify-between rounded-[33px] px-1.5 transition-[width] duration-[400ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${mini ? "w-[156px]" : "w-full max-w-md"}`}
      >
        {lens && !mini && (
          <span
            aria-hidden
            className="glass-lens absolute inset-y-1.5 left-0 rounded-[27px] transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
            style={{ width: lens.w, transform: `translateX(${lens.x}px)` }}
          />
        )}
        {items.map(({ href, label, picto, match, primary }) => {
          const active = match(path);
          const hidden = mini && !active && !primary;
          const target = !signedIn && PRIVATE.includes(href) ? `/connexion?suite=${encodeURIComponent(href)}` : href;
          return (
            <li
              key={href}
              className={`relative shrink-0 overflow-hidden transition-[width,opacity] duration-[400ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${hidden ? "w-0 opacity-0" : primary ? "w-[62px]" : "w-[64px]"}`}
              aria-hidden={hidden || undefined}
            >
              <Link
                href={target}
                tabIndex={hidden ? -1 : undefined}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-[54px] flex-col items-center justify-center gap-0.5 rounded-[27px] text-[10.5px] font-semibold transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.94] ${active ? "text-ink" : "text-ink-2"} ${mini && active ? "glass-lens" : ""}`}
              >
                {primary ? (
                  <span aria-hidden className="inline-flex h-[46px] w-[54px] items-center justify-center rounded-[23px] bg-cream text-night">
                    <Plus size={24} strokeWidth={2.2} />
                  </span>
                ) : (
                  <Picto name={picto} size={25} accent={active} />
                )}
                <span className={primary ? "sr-only" : ""}>{primary ? t("Créer un Moment") : t(label)}</span>
                {href === "/activite" && unread > 0 && <span className="absolute right-[18px] top-2 h-2 w-2 rounded-full bg-coral" />}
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
  const list = [base[0], base[1], explorer, base[2], base[3], { href: "/notifications", label: "Notifications", icon: Bell, picto: "bell", match: (p: string) => p.startsWith("/notifications") }];
  const tint: Record<string, string> = { "/": "bg-coral", "/dispos": "bg-lilac", "/explorer": "bg-paper", "/activite": "bg-primary", "/moi": "bg-paper-2", "/notifications": "bg-coral" };
  return (
    <nav aria-label={t("Navigation principale")} className="space-y-1.5">
      <Link
        href={signedIn ? "/creer" : "/connexion?suite=/creer"}
        className="mb-7 flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-cream text-[15px] font-semibold text-night transition-transform active:scale-[0.98]"
      >
        <Plus size={20} strokeWidth={3} aria-hidden /> {t("Créer un Moment")}
      </Link>
      {list.map(({ href, label, picto, match }) => {
        const active = match(path);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`group flex items-center gap-3 rounded-2xl p-1.5 pr-3 text-[15px] font-semibold transition-colors ${active ? "bg-paper text-night" : "text-ink-2 hover:bg-surface hover:text-ink"}`}
          >
            <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${active ? `${tint[href] ?? "bg-coral"} text-night` : "bg-surface-2 text-ink"}`} aria-hidden>
              <Picto name={picto} size={22} accent={active} />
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
