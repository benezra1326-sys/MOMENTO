"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

type Counts = { acces: number; moderation: number };
type Perm = "stats" | "members" | "act" | "moderate" | "export" | "settings" | "team";
type NavItem = [string] | [string, string, Perm] | [string, string, Perm, keyof Counts];

const NAV: NavItem[] = [
  ["Pilotage"],
  ["/bo", "Tableau de bord", "stats"],
  ["/bo/stats", "Statistiques et prévisions", "stats"],
  ["/bo/marketing", "Marketing et réseaux", "stats"],
  ["/bo/ia", "IA et API", "stats"],
  ["Communauté"],
  ["/bo/membres", "Membres", "members"],
  ["/bo/acces", "Accès et parrainages", "members", "acces"],
  ["/bo/moments", "Moments", "members"],
  ["Confiance"],
  ["/bo/moderation", "Modération", "moderate", "moderation"],
  ["/bo/securite", "Sécurité et journal", "settings"],
  ["Business"],
  ["/bo/revenus", "Abonnements et revenus", "stats"],
  ["/bo/demo", "Contenu démo", "settings"],
  ["/bo/reglages", "Réglages", "settings"],
  ["/bo/equipe", "Équipe", "team"],
];

export function BoNav({ name, role, perms, counts }: { name: string; role: string; perms: Perm[]; counts: Counts }) {
  // Titres de rubrique gardés seulement s'ils ont au moins une entrée visible.
  const items = NAV.filter((it) => it.length === 1 || perms.includes(it[2])).filter((it, i, all) => it.length > 1 || (all[i + 1] && all[i + 1].length > 1));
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/bo-icon.svg" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-[10px]" />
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
        {items.map((item, i) =>
          item.length === 1 ? (
            <div key={i} className="hidden px-2.5 pb-1 pt-4 text-xs text-muted md:block">{item[0]}</div>
          ) : (
            <Link key={item[0]} href={item[0]} className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-xl px-2.5 py-2 text-[15px] font-medium transition-colors ${active(item[0]) ? "bg-surface-2 text-ink" : "text-ink-2 hover:bg-surface"}`}>
              {item[1]}
              {item.length === 4 && counts[item[3]] > 0 && <span className={`rounded-full px-2 text-xs font-bold ${item[3] === "moderation" ? "bg-coral text-night" : "bg-primary text-white"}`}>{counts[item[3]]}</span>}
            </Link>
          ),
        )}
      </nav>
      <div className="hidden border-t border-border px-5 py-4 text-[13px] text-muted md:block">
        {name} · {role}<br /><Link href="/bo/compte" className="text-accent underline-offset-2 hover:underline">Mon compte et mot de passe</Link>
        <form action="/api/bo/logout" method="post" className="mt-2"><button className="text-accent underline-offset-2 hover:underline">Fermer le back-office</button></form>
      </div>
    </aside>
  );
}
