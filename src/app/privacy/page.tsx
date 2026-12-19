"use client";

import Link from "next/link";
import { ShieldCheck, Lock, Eye, Server, RefreshCw, ArrowLeft, Building2 } from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { LanguageToggle } from "@/components/shared/language-toggle";

export default function PrivacyPage() {
    const { t, lang } = useLanguage();
    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 landing-sf-pro font-sans antialiased tracking-tight selection:bg-emerald-500 selection:text-white">
            {/* Header / Nav */}
            <header className="border-b border-slate-800/80 bg-slate-900/50 backdrop-blur sticky top-0 z-50">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-emerald-400 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>{t("Retour à l'accueil", "Back to Home")}</span>
                    </Link>
                    <div className="flex items-center gap-3">
                        <LanguageToggle variant="dark" compact />
                        <div className="flex items-center gap-2.5">
                            <img src="/images/logo.png" alt="Kuettu Global POS" className="h-7 w-auto object-contain" />
                            <span className="font-extrabold tracking-tight text-white text-base">Kuettu Global POS</span>
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12 md:py-16">
                {/* Badge & Title */}
                <div className="mb-10 text-center sm:text-left">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-4">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {t("Protection des Données & Confidentialité Commerciale (RDC)", "Data Protection & Business Confidentiality (DRC)")}
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                        {t("Politique de Confidentialité & Sécurité des Données", "Privacy Policy & Data Security")}
                    </h1>
                    <p className="mt-3 text-slate-400 text-sm sm:text-base">
                        {t("Dernière mise à jour :", "Last updated:")} {new Date().toLocaleDateString(lang === "en" ? "en-US" : "fr-FR", { year: "numeric", month: "long", day: "numeric" })} &bull; {t("Applicable aux commerces opérant en République Démocratique du Congo (RDC).", "Applicable to businesses operating in the Democratic Republic of the Congo (DRC).")}
                    </p>
                </div>

                {/* Sections */}
                <div className="space-y-8 text-slate-300 text-sm sm:text-base leading-relaxed">
                    
                    {/* 1. Introduction */}
                    <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8 backdrop-blur">
                        <h2 className="text-xl font-bold text-white flex items-center gap-2.5 mb-4">
                            <span className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">1</span>
                            {t("Engagement de Confidentialité", "Confidentiality Commitment")}
                        </h2>
                        <p>
                            {t(
                                <>La plateforme <strong>Kuettu POS</strong> accorde une importance primordiale à la confidentialité, l&apos;intégrité et la souveraineté des données de votre entreprise. La présente politique définit la manière dont Kuettu collecte, traite, sécurise et protège vos informations commerciales, financières et d&apos;inventaire conformément au cadre légal applicable en <strong>République Démocratique du Congo (RDC)</strong>.</>,
                                <>The <strong>Kuettu POS</strong> platform places paramount importance on the confidentiality, integrity, and sovereignty of your business data. This policy defines how Kuettu collects, processes, secures, and protects your commercial, financial, and inventory information in accordance with the legal framework applicable in the <strong>Democratic Republic of the Congo (DRC)</strong>.</>
                            )}
                        </p>
                    </section>

                    {/* 2. Données Collectées */}
                    <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8 backdrop-blur">
                        <h2 className="text-xl font-bold text-white flex items-center gap-2.5 mb-4">
                            <span className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">2</span>
                            {t("Données Collectées", "Data Collected")}
                        </h2>
                        <p className="mb-3">
                            {t(
                                "Kuettu traite uniquement les données strictement nécessaires au fonctionnement de votre logiciel de caisse et de gestion :",
                                "Kuettu processes only the data strictly necessary for operating your POS and business management software:"
                            )}
                        </p>
                        <ul className="list-disc pl-5 space-y-2 text-slate-300">
                            <li><strong>{t("Informations du Marchand :", "Merchant Information:")}</strong> {t("Nom du propriétaire, dénomination commerciale, numéro de téléphone (WhatsApp/SMS), adresse email, ville (Kinshasa, Lubumbashi, Goma, etc.), RCCM ou Id. Nat (si renseigné).", "Owner name, business name, phone number (WhatsApp/SMS), email address, city (Kinshasa, Lubumbashi, Goma, etc.), RCCM or National ID (if provided).")}</li>
                            <li><strong>{t("Données d'Exploitation :", "Operational Data:")}</strong> {t("Liste des articles, références (SKU), prix de vente, coûts de revient, mouvements de stocks et alertes d'inventaire.", "Product catalog, SKUs, selling prices, cost prices, stock movements, and inventory alerts.")}</li>
                            <li><strong>{t("Données de Ventes & Transactions :", "Sales & Transaction Data:")}</strong> {t("Tickets de caisse, montants encaissés, modes de règlement (Cash USD, Franc Congolais CDF, M-Pesa, Airtel Money, Orange Money).", "Receipts, collected amounts, payment methods (USD Cash, Congolese Franc CDF, M-Pesa, Airtel Money, Orange Money).")}</li>
                            <li><strong>{t("Données des Utilisateurs :", "User Data:")}</strong> {t("Profils des caissiers, codes PIN hachés, journaux de session et historiques de clôture de caisse.", "Cashier profiles, hashed PIN codes, session logs, and register closing history.")}</li>
                        </ul>
                    </section>

                    {/* 3. Propriété Exclusive des Données */}
                    <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8 backdrop-blur">
                        <h2 className="text-xl font-bold text-white flex items-center gap-2.5 mb-4">
                            <span className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">3</span>
                            {t("Propriété Exclusive & Secret Commercial", "Exclusive Ownership & Trade Secrets")}
                        </h2>
                        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 mb-4 text-amber-200 text-sm">
                            {t(
                                <><strong>Garantie absolue :</strong> Kuettu ne vend, ne loue, ni ne divulgue <strong>JAMAIS</strong> vos chiffres d&apos;affaires, marges bénéficiaires ou listes de fournisseurs à aucun tiers ou concurrent.</>,
                                <><strong>Absolute Guarantee:</strong> Kuettu <strong>NEVER</strong> sells, rents, or discloses your revenue figures, profit margins, or supplier lists to any third party or competitor.</>
                            )}
                        </div>
                        <p>
                            {t(
                                "Toutes les données de vente, d'inventaire et de clientèle enregistrées dans votre espace restent votre propriété exclusive. Kuettu n'agit qu'en qualité d'opérateur technique d'hébergement et de synchronisation chiffrée.",
                                "All sales, inventory, and customer data recorded in your workspace remains your exclusive property. Kuettu acts solely as a technical hosting and encrypted synchronization provider."
                            )}
                        </p>
                    </section>

                    {/* 4. Sécurité et Mode Hors-Ligne */}
                    <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8 backdrop-blur">
                        <h2 className="text-xl font-bold text-white flex items-center gap-2.5 mb-4">
                            <span className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">4</span>
                            {t("Sécurité & Synchronisation Hors-Ligne (Offline First)", "Security & Offline-First Synchronization")}
                        </h2>
                        <p className="mb-3">
                            {t(
                                <>Pour répondre aux contraintes d&apos;instabilité du réseau Internet en RDC, Kuettu utilise une architecture <em>Offline-First</em> :</>,
                                <>To address Internet connectivity instability in the DRC and across Africa, Kuettu uses an <em>Offline-First</em> architecture:</>
                            )}
                        </p>
                        <ul className="list-disc pl-5 space-y-2 text-slate-300">
                            <li><strong>{t("Stockage Local Sécurisé :", "Secure Local Storage:")}</strong> {t("Les données de caisse courantes sont chiffrées et enregistrées localement sur l'appareil dans une base IndexedDB / SQLite isolée.", "Active register data is encrypted and stored locally on the device in an isolated IndexedDB / SQLite database.")}</li>
                            <li><strong>{t("Chiffrement en Transit :", "Encryption in Transit:")}</strong> {t("Toutes les synchronisations vers les serveurs cloud de Kuettu s'effectuent via des protocoles sécurisés SSL/TLS (HTTPS).", "All synchronizations to Kuettu cloud servers use secure SSL/TLS (HTTPS) protocols.")}</li>
                            <li><strong>{t("Authentification & PIN :", "Authentication & PIN:")}</strong> {t("Les mots de passe et codes PIN caissiers sont chiffrés selon des algorithmes cryptographiques irréversibles.", "Passwords and cashier PIN codes are encrypted using irreversible cryptographic hashing algorithms.")}</li>
                        </ul>
                    </section>

                    {/* 5. Notifications par SMS & WhatsApp */}
                    <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8 backdrop-blur">
                        <h2 className="text-xl font-bold text-white flex items-center gap-2.5 mb-4">
                            <span className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">5</span>
                            {t("Communications & Notifications (SMS / WhatsApp)", "Communications & Notifications (SMS / WhatsApp)")}
                        </h2>
                        <p>
                            {t(
                                "En créant un compte, vous acceptez de recevoir des notifications opérationnelles liées à la vie de votre compte : code de vérification, confirmation d'activation manuelle par nos administrateurs, alertes de clôture journalière ou rappels d'échéance de forfait. Vous pouvez configurer vos préférences d'alerte depuis les paramètres de votre établissement.",
                                "By creating an account, you agree to receive operational notifications related to your account: verification codes, manual activation confirmations, daily closing alerts, or plan renewal reminders. You can configure alert preferences from your store settings."
                            )}
                        </p>
                    </section>

                    {/* 6. Droits de Rectification et Suppression */}
                    <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8 backdrop-blur">
                        <h2 className="text-xl font-bold text-white flex items-center gap-2.5 mb-4">
                            <span className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">6</span>
                            {t("Vos Droits d'Accès, Rectification et Export", "Your Rights of Access, Rectification & Export")}
                        </h2>
                        <p>
                            {t(
                                "En tant que propriétaire du compte, vous disposez d'un droit d'accès, d'exportation intégrale de vos données (Excel / CSV) et de suppression définitive de votre établissement sur simple demande motivée adressée au support Kuettu.",
                                "As the account owner, you have the right to access, fully export your data (Excel / CSV), and permanently delete your business upon simple request to Kuettu Support."
                            )}
                        </p>
                    </section>

                    {/* 7. Contact Support */}
                    <section className="bg-slate-900/50 border border-slate-800 rounded-2xl p-6 sm:p-8 backdrop-blur">
                        <h2 className="text-xl font-bold text-white flex items-center gap-2.5 mb-4">
                            <span className="w-6 h-6 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">7</span>
                            {t("Contact et Délégué à la Sécurité", "Contact & Security Officer")}
                        </h2>
                        <p>
                            {t(
                                "Pour toute question relative à la protection de vos données ou pour signaler un incident technique, contactez l'équipe Kuettu :",
                                "For any questions regarding data protection or to report a technical incident, contact the Kuettu team:"
                            )}
                        </p>
                        <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-slate-800 text-sm space-y-1">
                            <p><strong className="text-white">{t("Kuettu Global POS - Département Sécurité & Conformité", "Kuettu Global POS - Security & Compliance Department")}</strong></p>
                            <p className="text-slate-400">{t("Kinshasa & Bukavu, République Démocratique du Congo", "Kinshasa & Bukavu, Democratic Republic of the Congo")}</p>
                            <p className="text-emerald-400">{t("Email : support@kuettu.com | WhatsApp Officiel : +243 990 387 237", "Email: support@kuettu.com | Official WhatsApp: +243 990 387 237")}</p>
                        </div>
                    </section>

                </div>

                {/* Footer links */}
                <div className="mt-12 pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
                    <p>&copy; {new Date().getFullYear()} Kuettu Global POS. {t("Tous droits réservés.", "All rights reserved.")}</p>
                    <div className="flex gap-4">
                        <Link href="/terms" className="hover:text-emerald-400 transition-colors">
                            {t("Conditions Générales d'Utilisation", "Terms of Service")}
                        </Link>
                        <Link href="/auth/login" className="hover:text-emerald-400 transition-colors">
                            {t("Connexion", "Sign In")}
                        </Link>
                    </div>
                </div>
            </main>
        </div>
    );
}
