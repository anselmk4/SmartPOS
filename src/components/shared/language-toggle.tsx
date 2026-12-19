"use client";

import React from "react";
import { Globe } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";

interface LanguageToggleProps {
  variant?: "light" | "dark";
  compact?: boolean;
  className?: string;
}

export function LanguageToggle({
  variant = "light",
  compact = false,
  className = "",
}: LanguageToggleProps) {
  const { lang, setLang } = useLanguage();

  const wrapperClasses =
    variant === "dark"
      ? "bg-slate-800/90 border-slate-700 text-slate-300"
      : "bg-slate-100 border-slate-200 text-slate-600";

  const activeClasses =
    variant === "dark"
      ? "bg-blue-600 text-white shadow-sm"
      : "bg-white text-slate-900 shadow-sm";

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-xl border text-[11px] font-bold ${wrapperClasses} ${className}`}
    >
      {!compact && <Globe className="w-3.5 h-3.5 mx-1.5 opacity-70 shrink-0" />}
      <button
        type="button"
        onClick={() => setLang("fr")}
        className={`px-2 py-1 rounded-lg transition-all ${
          lang === "fr" ? activeClasses : "hover:opacity-80"
        }`}
      >
        FR
      </button>
      <button
        type="button"
        onClick={() => setLang("en")}
        className={`px-2 py-1 rounded-lg transition-all ${
          lang === "en" ? activeClasses : "hover:opacity-80"
        }`}
      >
        EN
      </button>
    </div>
  );
}
