"use client";

import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import LandingPage from "../page";

export default function EnglishLandingPage() {
  const { setLang } = useLanguage();

  useEffect(() => {
    setLang("en");
  }, [setLang]);

  return <LandingPage />;
}
