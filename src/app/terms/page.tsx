"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck, FileText, ArrowLeft, CheckCircle2, Lock, Scale, Building2, HelpCircle } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { LanguageToggle } from "@/components/shared/language-toggle";

export default function TermsPage() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4 sm:px-6 lg:px-8 landing-sf-pro font-sans antialiased tracking-tight">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Navigation & Header */}
        <div>
          <div className="flex items-center justify-between mb-6">
            <Link
              href="/auth/register"
              className="inline-flex items-center gap-2 text-xs font-bold text-blue-400 hover:text-blue-300 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t("Retour à l'inscription", "Back to Sign Up")}</span>
            </Link>
            <LanguageToggle variant="dark" compact />
          </div>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-600/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
              <Scale className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-white">
                {t("Conditions Générales d'Utilisation & Contrat de Service", "Terms of Service & Service Agreement")}
              </h1>
              <p className="text-xs text-slate-400 mt-1 font-mono">
                {t("Kuettu Global POS • Édition République Démocratique du Congo & Espace OHADA", "Kuettu Global POS • Democratic Republic of the Congo & OHADA Edition")}
              </p>
            </div>
          </div>
        </div>

        {/* Contract Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-8 text-xs sm:text-sm text-slate-300 leading-relaxed shadow-2xl">
          {/* Article 1 */}
          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span className="text-blue-400">{t("Article 1 :", "Section 1:")}</span>
              <span>{t("Objet du Contrat & Présentation du Service", "Purpose & Service Overview")}</span>
            </h2>
            <p>
              {t(
                <>Le présent contrat régit les relations contractuelles entre <b>Kuettu Corporation</b> (ci-après désigné « <i>Le Prestataire</i> » ou « <i>Kuettu</i> ») et le commerçant, entreprise ou établissement utilisateur (ci-après désigné « <i>Le Client</i> » ou « <i>La Boutique</i> »).</>,
                <>This agreement governs the contractual relationship between <b>Kuettu Corporation</b> (hereinafter referred to as &ldquo;<i>The Provider</i>&rdquo; or &ldquo;<i>Kuettu</i>&rdquo;) and the subscribing merchant, company, or establishment (hereinafter referred to as &ldquo;<i>The Client</i>&rdquo; or &ldquo;<i>The Store</i>&rdquo;).</>
              )}
            </p>
            <p>
              {t(
                "Kuettu Global POS est une solution logicielle SaaS (Software as a Service) de caisse enregistreuse tactile, de gestion des stocks, de facturation, de suivi des dettes et de réconciliation financière fonctionnant en mode hybride (100% hors-ligne local via IndexedDB et synchronisation Cloud sécurisée).",
                "Kuettu Global POS is a SaaS (Software as a Service) solution for touch point-of-sale, inventory management, invoicing, debt tracking, and financial reconciliation operating in hybrid mode (100% local offline via IndexedDB with secure Cloud synchronization)."
              )}
            </p>
          </section>

          {/* Article 2 */}
          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span className="text-blue-400">{t("Article 2 :", "Section 2:")}</span>
              <span>{t("Propriété des Données Commerciales", "Ownership of Business Data")}</span>
            </h2>
            <p>
              {t(
                "Le Client conserve la **pleine et entière propriété exclusive** de toutes les données enregistrées dans son application (catalogue de produits, prix de vente et d'achat, chiffre d'affaires, identités des clients et créances).",
                "The Client retains full and exclusive ownership of all data recorded in their application (product catalog, selling and purchase prices, revenue, customer identities, and receivables)."
              )}
            </p>
            <p>
              {t(
                "Kuettu s'interdit formellement de divulguer, commercialiser, céder ou exploiter à des tiers les chiffres d'affaires, les marges ou les carnets de dettes du Client.",
                "Kuettu strictly prohibits disclosing, selling, transferring, or exploiting the Client's revenues, margins, or debt ledgers to any third party."
              )}
            </p>
          </section>

          {/* Article 3 */}
          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span className="text-blue-400">{t("Article 3 :", "Section 3:")}</span>
              <span>{t("Fonctionnement Hors-Ligne & Sauvegardes", "Offline Operation & Backups")}</span>
            </h2>
            <p>
              {t(
                <>Kuettu Global POS est conçu selon l&apos;architecture « <i>Offline-First</i> ». Toutes les opérations de caisse (ventes, encaissements, impressions de tickets, mises en attente de tables) s&apos;exécutent instantanément sans connexion Internet active.</>,
                <>Kuettu Global POS is built on an <i>Offline-First</i> architecture. All POS operations (sales, payments, receipt printing, table holds) execute instantaneously without an active Internet connection.</>
              )}
            </p>
            <p>
              {t(
                "Dès qu'une connexion Internet est disponible (Wi-Fi, 3G/4G/5G), les données sont automatiquement sauvegardées et répliquées de manière chiffrée sur les serveurs sécurisés Cloud de Kuettu.",
                "As soon as an Internet connection is available (Wi-Fi, 3G/4G/5G), data is automatically backed up and encrypted onto Kuettu's secure Cloud servers."
              )}
            </p>
          </section>

          {/* Article 4 */}
          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span className="text-blue-400">{t("Article 4 :", "Section 4:")}</span>
              <span>{t("Abonnements, Forfaits & Modalités de Paiement", "Subscriptions, Plans & Payment Terms")}</span>
            </h2>
            <p>
              {t(
                "Le service propose une formule d'évaluation gratuite ainsi que des forfaits mensuels et annuels payants (BASIC, PRO, BUSINESS) offrant des fonctionnalités étendues (multi-caisses, envoi WhatsApp, transferts inter-dépôts).",
                "The service offers a free trial plan as well as paid monthly and annual plans (BASIC, PRO, BUSINESS) providing extended capabilities (multi-register, WhatsApp reminders, inter-warehouse transfers)."
              )}
            </p>
            <p>
              {t(
                "Les règlements s'effectuent en Francs Congolais (CDF) ou Dollars Américains (USD) via les canaux agréés en RDC : Mobile Money (M-Pesa, Airtel Money, Orange Money, Afrimoney), carte bancaire ou versement direct. Tout mois entamé reste acquis.",
                "Payments are made in Congolese Francs (CDF) or US Dollars (USD) via approved channels: Mobile Money (M-Pesa, Airtel Money, Orange Money, Afrimoney), bank card, or direct transfer. Any billing period started is non-refundable."
              )}
            </p>
          </section>

          {/* Article 5 */}
          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span className="text-blue-400">{t("Article 5 :", "Section 5:")}</span>
              <span>{t("Sécurité des Accès & Comptes Employés", "Access Security & Staff Accounts")}</span>
            </h2>
            <p>
              {t(
                <>Le compte <b>Propriétaire</b> est le compte administrateur maître responsable de la configuration de la boutique et de l&apos;attribution des codes PIN du personnel (caissiers, serveurs, managers).</>,
                <>The <b>Owner</b> account is the master administrator account responsible for store configuration and assigning staff PIN codes (cashiers, waiters, managers).</>
              )}
            </p>
            <p>
              {t(
                "Chaque nouvel appareil (téléphone, tablette, ordinateur) doit être authentifié par le Propriétaire avant de permettre l'ouverture des sessions des employés.",
                "Each new device (phone, tablet, computer) must be authenticated by the Owner before staff sessions can be opened."
              )}
            </p>
          </section>

          {/* Article 6 */}
          <section className="space-y-2">
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span className="text-blue-400">{t("Article 6 :", "Section 6:")}</span>
              <span>{t("Droit Applicable & Juridiction Compétente", "Governing Law & Jurisdiction")}</span>
            </h2>
            <p>
              {t(
                "Le présent contrat est soumis au droit de la République Démocratique du Congo et aux règles de l'Acte Uniforme OHADA portant sur le droit commercial général. Tout litige relatif à l'interprétation ou à l'exécution du présent contrat sera soumis aux tribunaux de commerce compétents de Kinshasa, après tentative de règlement à l'amiable.",
                "This agreement is governed by the laws of the Democratic Republic of the Congo and the OHADA Uniform Act on General Commercial Law. Any dispute relating to the interpretation or performance of this agreement shall be submitted to the competent commercial courts of Kinshasa, following an amicable settlement attempt."
              )}
            </p>
          </section>

          {/* Bottom Footer */}
          <div className="pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-400">
              {t("Dernière mise à jour :", "Last updated:")} <b>{t("Septembre 2026", "September 2026")}</b> • Kuettu Corporation RDC
            </div>
            <Link
              href="/privacy"
              className="text-xs font-bold text-blue-400 hover:text-blue-300 underline underline-offset-4"
            >
              {t("Consulter la Politique de Confidentialité", "View Privacy Policy")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
