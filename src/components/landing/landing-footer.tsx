"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  Store,
  ShieldCheck,
  Smartphone,
  MessageCircle,
  CreditCard,
  WifiOff,
  Cloud,
  Printer,
  Barcode,
  HelpCircle,
  Lock,
  ArrowRight,
  Sparkles,
  ExternalLink,
  MapPin,
  Phone,
  Mail,
  Heart,
  Globe,
  Layers,
} from "lucide-react";

export default function LandingFooter() {
  const { t } = useLanguage();
  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800/80 pt-16 pb-10 px-4 sm:px-6 lg:px-8 font-sans relative overflow-hidden">
      {/* Background Ambient Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-emerald-500/10 blur-[140px] rounded-full pointer-events-none" />

      <div className="max-w-7xl mx-auto relative z-10 space-y-12">
        {/* Top Newsletter & Brand Banner */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/40 rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-2xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <div className="flex items-center gap-3 mb-2">
              <div className="bg-white p-2 rounded-2xl border border-slate-700 shadow-md">
                <img src="/images/logo.png" alt="Kuettu Global POS" className="h-7 w-auto object-contain" />
              </div>
              <div>
                <h3 className="text-xl font-black text-white">Kuettu Global POS</h3>
                <p className="text-xs text-emerald-400 font-semibold">{t("Le Micro-ERP Caisse & Gestion N°1 en Afrique", "Africa's #1 Offline-First POS & Micro-ERP")}</p>
              </div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed mt-2">
              {t(
                "Solution complète de point de vente, gestion des stocks, carnet de dettes avec relance WhatsApp et encaissement Mobile Money (M-Pesa, Airtel, Orange, Afrimoney). Fonctionne 100% hors-ligne avec synchronisation Cloud.",
                "Complete point-of-sale, inventory management, debt ledger with 1-click WhatsApp reminders, and Mobile Money payments (M-Pesa, Airtel, Orange, Afrimoney). Works 100% offline with seamless Cloud sync."
              )}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
            <Link
              href="/auth/register"
              className="w-full sm:w-auto py-3 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-lg shadow-emerald-950 transition-all flex items-center justify-center gap-2 touch-press"
            >
              <span>{t("Créer mon Compte Gratuit", "Create Free Account")}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/pos"
              className="w-full sm:w-auto py-3 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 flex items-center justify-center gap-2 transition-all touch-press"
            >
              <Store className="w-4 h-4 text-emerald-400" />
              <span>{t("Ouvrir la Caisse", "Open POS")}</span>
            </Link>
          </div>
        </div>

        {/* 5 Navigation Columns */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-8 pt-4">
          {/* Column 1: Produit & Caisse */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-blue-400" />
              <span>{t("Caisse & Ventes", "POS & Sales")}</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/pos" className="hover:text-blue-400 transition-colors">
                  {t("Caisse Tactile 0ms (Offline)", "0ms Touch POS (Offline)")}
                </Link>
              </li>
              <li>
                <Link href="/debts" className="hover:text-blue-400 transition-colors">
                  {t("Carnet de Dettes & WhatsApp", "Debt Ledger & WhatsApp")}
                </Link>
              </li>
              <li>
                <Link href="/inventory" className="hover:text-blue-400 transition-colors">
                  {t("Gestion des Stocks & Alertes", "Inventory & Low-Stock Alerts")}
                </Link>
              </li>
              <li>
                <Link href="/sales" className="hover:text-blue-400 transition-colors">
                  {t("Historique des Ventes & Reçus", "Sales History & Receipts")}
                </Link>
              </li>
              <li>
                <Link href="/owner" className="hover:text-blue-400 transition-colors">
                  {t("Multi-Magasins & Dépôts", "Multi-Store & Warehouses")}
                </Link>
              </li>
              <li>
                <Link href="/reports" className="hover:text-blue-400 transition-colors">
                  {t("Rapports & Clôtures Journalières", "Reports & Daily Z-Closing")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Solutions par Métier */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <span>{t("Par Secteur", "By Industry")}</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/#types" className="hover:text-indigo-400 transition-colors">
                  {t("Alimentations & Supérettes", "Grocery & Mini-Markets")}
                </Link>
              </li>
              <li>
                <Link href="/#types" className="hover:text-indigo-400 transition-colors">
                  {t("Restaurants, Bars & Terrasses", "Restaurants, Bars & Lounges")}
                </Link>
              </li>
              <li>
                <Link href="/#types" className="hover:text-indigo-400 transition-colors">
                  {t("Quincailleries & Matériaux", "Hardware & Building Materials")}
                </Link>
              </li>
              <li>
                <Link href="/#types" className="hover:text-indigo-400 transition-colors">
                  {t("Prêt-à-porter & Boutiques Mode", "Apparel & Fashion Boutiques")}
                </Link>
              </li>
              <li>
                <Link href="/#types" className="hover:text-indigo-400 transition-colors">
                  {t("Dépôts de Boissons & Grossistes", "Beverage Depots & Wholesalers")}
                </Link>
              </li>
              <li>
                <Link href="/#types" className="hover:text-indigo-400 transition-colors">
                  {t("Services d'Impression & Bureautique", "Printing & Office Services")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Paiements & Matériels */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t("Paiements & POS", "Payments & Hardware")}</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/billing" className="hover:text-emerald-400 transition-colors">
                  Vodacom M-Pesa RDC
                </Link>
              </li>
              <li>
                <Link href="/billing" className="hover:text-emerald-400 transition-colors">
                  Airtel Money RDC
                </Link>
              </li>
              <li>
                <Link href="/billing" className="hover:text-emerald-400 transition-colors">
                  Orange Money RDC
                </Link>
              </li>
              <li>
                <Link href="/billing" className="hover:text-emerald-400 transition-colors">
                  Afrimoney
                </Link>
              </li>
              <li>
                <Link href="/#hardware" className="hover:text-emerald-400 transition-colors">
                  {t("Imprimantes Thermiques 58/80mm", "Thermal Printers 58/80mm")}
                </Link>
              </li>
              <li>
                <Link href="/#hardware" className="hover:text-emerald-400 transition-colors">
                  {t("Scanners & Douchettes Code-barres", "Barcode Scanners")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Ressources & Support */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
              <span>{t("Ressources & Aide", "Resources & Help")}</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/#faq" className="hover:text-amber-400 transition-colors">
                  {t("Foire Aux Questions (FAQ)", "Frequently Asked Questions (FAQ)")}
                </Link>
              </li>
              <li>
                <Link href="/#pricing" className="hover:text-amber-400 transition-colors">
                  {t("Tarifs & Abonnements", "Pricing & Plans")}
                </Link>
              </li>
              <li>
                <Link href="/guide" className="hover:text-amber-400 transition-colors font-semibold text-emerald-400">
                  {t("Guide Pas-à-Pas (Onboarding & Paiement)", "Step-by-Step Guide (Onboarding & Billing)")}
                </Link>
              </li>
              <li>
                <a
                  href="https://wa.me/243990387237?text=Bonjour%20Kuettu%20Global%20POS,%20j%27aimerais%20une%20assistance%20directe%20pour%20mon%20commerce."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-emerald-400 transition-colors flex items-center gap-1"
                >
                  <MessageCircle className="w-3 h-3 text-emerald-400" />
                  <span>{t("Assistance WhatsApp (+243 990 387 237)", "WhatsApp Support (+243 990 387 237)")}</span>
                </a>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-blue-400 transition-colors flex items-center gap-1">
                  <Lock className="w-3 h-3 text-blue-400" />
                  <span>{t("Espace Super-Admin", "Super-Admin Portal")}</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 5: Sécurité & Légal */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-purple-400" />
              <span>{t("Sécurité & Légal", "Security & Legal")}</span>
            </h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li>
                <Link
                  href="/terms"
                  className="hover:text-purple-400 font-semibold text-slate-300 transition-colors flex items-center gap-1"
                >
                  <span>{t("Conditions d'Utilisation (CGU)", "Terms of Service")}</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="hover:text-purple-400 font-semibold text-slate-300 transition-colors flex items-center gap-1"
                >
                  <span>{t("Politique de Confidentialité", "Privacy Policy")}</span>
                </Link>
              </li>
              <li>
                <span className="text-slate-300 font-semibold block">{t("Chiffrement AES-256", "AES-256 Encryption")}</span>
                <span className="text-[10px] text-slate-500">{t("Données Cloud chiffrées", "Encrypted Cloud Data")}</span>
              </li>
              <li>
                <span className="text-slate-300 font-semibold block">{t("Architecture Offline-First", "Offline-First Architecture")}</span>
                <span className="text-[10px] text-slate-500">{t("Base locale protégée", "Protected Local Database")}</span>
              </li>
              <li>
                <div className="pt-2 text-[11px] text-slate-400 space-y-1">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-blue-400" />
                    <span>Kinshasa • Goma • Lubumbashi</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Globe className="w-3 h-3 text-emerald-400" />
                    <span>{t("République Démocratique du Congo", "Democratic Republic of the Congo")}</span>
                  </div>
                </div>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar with Powered by Kuettu Corporation */}
        <div className="pt-8 mt-8 border-t border-slate-800/80 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-3 flex-wrap justify-center md:justify-start">
            <span>© {new Date().getFullYear()} Kuettu Global POS. {t("Tous droits réservés.", "All rights reserved.")}</span>
            <span className="text-slate-600">•</span>
            <Link href="/terms" className="hover:text-emerald-400 text-slate-400 transition-colors">
              {t("Conditions Générales", "Terms of Use")}
            </Link>
            <span className="text-slate-600">•</span>
            <Link href="/privacy" className="hover:text-emerald-400 text-slate-400 transition-colors">
              {t("Confidentialité RDC", "Privacy Policy")}
            </Link>
          </div>

          {/* Essential Powered by Kuettu Corporation badge */}
          <div className="flex items-center gap-2.5 bg-slate-900/90 px-4 py-2 rounded-2xl border border-slate-800 shadow-md">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-medium text-slate-300">
              Powered by{" "}
              <b className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-300 to-sky-400 font-black">
                Kuettu Corporation
              </b>
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px] text-slate-500">
            <span>Version 3.0 Enterprise</span>
            <span>•</span>
            <span>RDC Cloud Node</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
