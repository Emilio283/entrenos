"use client";

import "@/lib/client/drafts";

import { createContext, useContext, useLayoutEffect, type ReactNode } from "react";
import type { Language, Theme } from "@/lib/domain/types";
import { text } from "@/lib/text";

const Locale = createContext<Language>("en");

export function LanguageProvider({ language, theme, children }: {
  language: Language;
  theme: Theme | null;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dataset.theme = theme ?? "";
  }, [language, theme]);
  return <Locale value={language}>{children}</Locale>;
}

export function useText() {
  const language = useContext(Locale);
  return { t: text[language], locale: language === "es" ? "es-UY" : "en-US" };
}
