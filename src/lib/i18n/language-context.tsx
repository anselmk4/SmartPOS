"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export type Language = "fr" | "en";

interface LanguageContextValue {
  lang: Language;
  isEn: boolean;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  /** Inline bilingual helper: returns en when lang === "en", otherwise fr */
  t: <T = string>(fr: T, en: T) => T;
}

const STORAGE_KEY = "globalpos_lang";

const LanguageContext = createContext<LanguageContextValue>({
  lang: "fr",
  isEn: false,
  setLang: () => {},
  toggleLang: () => {},
  t: (fr) => fr,
});

export function LanguageProvider({
  children,
  initialLang,
}: {
  children: React.ReactNode;
  initialLang?: Language;
}) {
  const [lang, setLangState] = useState<Language>(initialLang ?? "fr");

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. Check URL query ?lang=en|fr
    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get("lang");
    if (urlLang === "en" || urlLang === "fr") {
      setLangState(urlLang);
      localStorage.setItem(STORAGE_KEY, urlLang);
      document.documentElement.lang = urlLang;
      return;
    }

    // 2. Check /en path prefix
    if (window.location.pathname === "/en" || window.location.pathname.startsWith("/en/")) {
      setLangState("en");
      localStorage.setItem(STORAGE_KEY, "en");
      document.documentElement.lang = "en";
      return;
    }

    // 3. Fallback to persisted user choice
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "fr") {
      setLangState(saved);
      document.documentElement.lang = saved;
    }
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next;
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "fr" ? "en" : "fr");
  }, [lang, setLang]);

  const t = useCallback(
    <T = string>(fr: T, en: T): T => (lang === "en" ? en : fr),
    [lang]
  );

  return (
    <LanguageContext.Provider
      value={{
        lang,
        isEn: lang === "en",
        setLang,
        toggleLang,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
