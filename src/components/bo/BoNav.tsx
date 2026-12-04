"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

type Counts = { acces: number; moderation: number };
type NavItem = [string] | [string, string] | [string, string, keyof Counts];

const NAV: NavItem[] = [
  ["Pilotage"],
  ["/bo", "Tableau de bord"],
  ["/bo/stats", "Statistiques et prévisions"],
  ["/bo/marketing", "Marketing et réseaux"],
  ["/bo/ia", "IA et API"],
  ["Communauté"],
  ["/bo/membres", "Membres"],
  ["/bo/acces", "Accès et parrainages", "acces"],
  ["/bo/moments", "Moments"],
  ["Confiance"],
  ["/bo/moderation", "Modération", "moderation"],
  ["/bo/securite", "Sécurité et journal"],
  ["Business"],
  ["/bo/revenus", "Abonnements et revenus"],
  ["/bo/demo", "Contenu démo"],
  ["/bo/reglages", "Réglages"],
];

export function BoNav({ name, counts }: { name: string; counts: Counts }) {
  const path = usePathname();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const active = (href: string) => (href === "/bo" ? path === "/bo" : path === href || path.startsWith(`${href}/`));
  return (
    <aside className="sticky top-0 z-20 border-b border-border bg-[#17111f] md:h-dvh md:overflow-auto md:border-b-0 md:border-r">
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-4 md:px-5 md:pb-4 md:pt-5">
        <span className="h-8 w-8 shrink-0 rounded-[10px] bg-signature" aria-hidden />
        <div className="min-w-0">
          <div className="font-display text-lg font-bold leading-tight">Upclose</div>
          <div className="text-xs text-muted">Back-office</div>
        </div>
      </div>
      <form
        className="px-3 pb-2 md:px-4"
        onSubmit={(e) => {
          e.preventDefault();
          const q = input.current?.value.trim();
          if (q) router.push(`/bo/recherche?q=${encodeURIComponent(q)}`);
        }}
      >
        <input ref={input} name="q" type="search" placeholder="Rechercher (⌘K)" aria-label="Rechercher un membre ou un Moment" className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-base text-ink placeholder:text-muted md:text-sm" />
      </form>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-0.5 md:px-3" aria-label="Sections du back-office">
        {NAV.map((item, i) =>
          item.length === 1 ? (
            <div key={i} className="hidden px-2.5 pb-1 pt-4 text-xs text-muted md:block">{item[0]}</div>
          ) : (
            <Link key={item[0]} href={item[0]} className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl px-2.5 py-2 text-[15px] font-medium transition-colors ${active(item[0]) ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface"}`}>
              {item[1]}
              {item.length === 3 && counts[item[2]] > 0 && <span className={`rounded-full px-2 text-xs font-bold ${item.length === 3 && item[2] === "moderation" ? "bg-coral text-night" : "bg-primary text-white"}`}>{item.length === 3 ? counts[item[2]] : null}</span>}
            </Link>
          ),
        )}
      </nav>
      <div className="hidden border-t border-border px-5 py-4 text-[13px] text-muted md:block">
        {name} · admin<br />Double authentification active
        <form action="/api/bo/logout" method="post" className="mt-2"><button className="text-accent underline-offset-2 hover:underline">Fermer le back-office</button></form>
      </div>
    </aside>
  );
}
