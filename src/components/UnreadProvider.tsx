"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useT } from "./I18nProvider";

/**
 * Pastille des notifications non lues. Le nombre vient du serveur au premier affichage, puis se
 * met à jour à chaque changement de page et toutes les minutes : lire ses notifications la fait
 * disparaître tout de suite, et une nouvelle notification apparaît sans recharger.
 */
const UnreadContext = createContext<number | null>(null);

export function UnreadProvider({ initial, enabled, children }: { initial: number; enabled: boolean; children: React.ReactNode }) {
  const [count, setCount] = useState(initial);
  const pathname = usePathname();
  useEffect(() => setCount(initial), [initial]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () =>
      fetch("/api/me/notifications/count", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (live && j?.ok && typeof j.data?.count === "number") setCount(j.data.count);
        })
        .catch(() => {});
    load();
    const id = setInterval(() => document.visibilityState === "visible" && load(), 60_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [pathname, enabled]);
  return <UnreadContext.Provider value={count}>{children}</UnreadContext.Provider>;
}

/** Nombre de non lues : celui du fournisseur s'il existe, sinon la valeur reçue du serveur. */
export function useUnread(fallback: number) {
  const v = useContext(UnreadContext);
  return v ?? fallback;
}

export function UnreadBell({ fallback }: { fallback: number }) {
  const t = useT();
  const unread = useUnread(fallback);
  return (
    <>
      <span className="sr-only">{unread ? t("Notifications, {n} non lues", { n: unread }) : t("Notifications")}</span>
      <Bell size={21} aria-hidden />
      {unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-coral ring-2 ring-bg" />}
    </>
  );
}
