"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createAdAuthI18n, defaultAdAuthI18n, type AdAuthI18n, type AdAuthI18nOptions } from "./create.ts";

const AdAuthI18nContext = createContext<AdAuthI18n>(defaultAdAuthI18n);

export function AdAuthI18nProvider({
  locale,
  messages,
  children,
}: AdAuthI18nOptions & { children: ReactNode }) {
  const value = useMemo(
    () => createAdAuthI18n({ locale, messages }),
    [locale, messages],
  );
  return <AdAuthI18nContext.Provider value={value}>{children}</AdAuthI18nContext.Provider>;
}

export function useAdAuthI18n() {
  return useContext(AdAuthI18nContext);
}

export type { AdAuthI18n, AdAuthI18nOptions };
