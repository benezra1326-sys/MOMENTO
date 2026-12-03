"use client";

import { formatRelative } from "@/lib/time";
import { useLocale } from "./I18nProvider";

/**
 * « il y a 2 minutes » : calculé au rendu, donc légèrement différent entre le serveur et le navigateur.
 * suppressHydrationWarning évite l'erreur d'hydratation pour ce seul texte.
 */
export function RelativeTime({ date }: { date: Date | string }) {
  const locale = useLocale();
  const iso = typeof date === "string" ? date : date.toISOString();
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {formatRelative(iso, locale)}
    </time>
  );
}
