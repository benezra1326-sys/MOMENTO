"use client";

import { createContext, useContext, useMemo } from "react";
import { makeT, type Locale, type T } from "@/lib/i18n/core";

const Ctx = createContext<{ locale: Locale; t: T; grammar: string | null }>({ locale: "fr", t: makeT("fr"), grammar: null });

export function I18nProvider({ locale, grammar = null, children }: { locale: Locale; grammar?: string | null; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeT(locale), grammar }), [locale, grammar]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useT() {
  return useContext(Ctx).t;
}

export function useLocale() {
  return useContext(Ctx).locale;
}

/** Accord choisi par la personne connectée (« f », « m » ou neutre) : t("Je suis prêt(e)", { _g: useGrammar() }). */
export function useGrammar() {
  return useContext(Ctx).grammar;
}
