"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/auth-context";
import { useSync } from "@/lib/sync/sync-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/dexie-db";
import { PawaPayModal } from "@/components/billing/pawapay-modal";
import { SubscriptionInvoiceModal } from "@/components/billing/subscription-invoice-modal";
import { getPlanPriceInfo, getTenantTrialInfo } from "@/lib/constants/plans";
import type { SubscriptionPlan, Subscription } from "@/lib/shared/types";
import {
  CreditCard,
  CheckCircle2,
  Sparkles,
  Zap,
  ShieldCheck,
  Building,
  Smartphone,
  Check,
  ArrowRight,
  X,
  Phone,
  Coins,
  Crown,
  Receipt,
  FileSpreadsheet,
  ArrowRightLeft,
  Lock,
  AlertTriangle,
  Calendar,
  RefreshCw,
  Users,
  Flame,
  History,
  Clock,
  Download,
  AlertCircle,
  FileText,
  Eye,
  Gift,
  DollarSign,
} from "lucide-react";

function BillingPageContent() {
  const { tenant, isOwner, updateTenantPlan, cancelSubscription } = useAuth();
  const { formatMoney, rawCurrency } = useSync();
  const { t, isEn } = useLanguage();
  const searchParams = useSearchParams();

  const planParam = searchParams?.get("plan") as SubscriptionPlan | null;
  const isRequired = searchParams?.get("required") === "true";
  const isCheckout = searchParams?.get("checkout") === "true";

  const [selectedPlanToBuy, setSelectedPlanToBuy] = useState<SubscriptionPlan | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const [displayCurrency, setDisplayCurrency] = useState<string>(rawCurrency || "CDF");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "annual">("monthly");
  const [cloudSubscriptions, setCloudSubscriptions] = useState<Subscription[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [selectedInvoiceSubscription, setSelectedInvoiceSubscription] = useState<Subscription | null>(null);

  // Local Dexie subscriptions for reactive offline-first tracking
  const localSubscriptions =
    useLiveQuery(
      async () => {
        try {
          if (typeof window === "undefined" || !tenant?.id) return [];
          return await db.subscriptions
            .where("tenantId")
            .equals(tenant.id)
            .reverse()
            .sortBy("createdAt");
        } catch {
          return [];
        }
      },
      [tenant?.id]
    ) || [];

  // Fetch Cloud Subscriptions from PostgreSQL on mount
  useEffect(() => {
    if (tenant?.id) {
      setIsLoadingHistory(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("kuettu_session_token") : null;
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      fetch(`/api/v1/payments/subscriptions`, { headers, credentials: "include" })
        .then((res) => res.json())
        .then(async (data) => {
          if (data.success && data.subscriptions) {
            setCloudSubscriptions(data.subscriptions);
            // Save to Dexie without duplicates
            for (const sub of data.subscriptions) {
              if (sub.transactionId) {
                const existing = await db.subscriptions.where("transactionId").equals(sub.transactionId).toArray();
                for (const old of existing) {
                  if (old.id !== sub.id) {
                    await db.subscriptions.delete(old.id);
                  }
                }
              }
              await db.subscriptions.put(sub);
            }
          }
        })
        .catch((err) => console.warn("[Billing] Subscriptions fetch error:", err))
        .finally(() => setIsLoadingHistory(false));
    }
  }, [tenant?.id]);

  // Open modal if redirected with plan parameter
  useEffect(() => {
    if (planParam && (planParam === "BASIC" || planParam === "PRO" || planParam === "BUSINESS")) {
      setSelectedPlanToBuy(planParam);
    }
  }, [planParam]);

  const currentPlan = tenant?.plan || "FREE";
  const planStatus = tenant?.planStatus || "ACTIVE";
  const isPaidPlan = currentPlan === "BASIC" || currentPlan === "PRO" || currentPlan === "BUSINESS";
  const isCancelled = planStatus === "CANCELLED";

  // Merge subscriptions (Dexie + Cloud deduplicated strictly by transactionId)
  const allSubscriptionsMap = new Map<string, any>();
  [...(cloudSubscriptions || []), ...(localSubscriptions || [])].forEach((s) => {
    if (!s) return;
    const key = (s.transactionId && s.transactionId.trim()) || s.id;
    if (key) {
      allSubscriptionsMap.set(key, s);
    }
  });
  const allSubscriptions = Array.from(allSubscriptionsMap.values()).sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );

  const hasActiveSubscription = allSubscriptions.some(
    (s) => s.paymentStatus === "ACTIVE" && (!s.periodEnd || new Date(s.periodEnd).getTime() >= Date.now())
  );
  const trialInfo = getTenantTrialInfo(tenant, hasActiveSubscription);
  const { isFreePlan, isTrialExpired, isPaymentRequired, daysRemaining: trialDaysRemaining } = trialInfo;

  const plans = [
    {
      id: "FREE" as SubscriptionPlan,
      name: t("Découverte (Essai 7j)", "Discovery (7-Day Trial)"),
      priceInfo: getPlanPriceInfo("FREE", displayCurrency),
      badge: isTrialExpired
        ? t("Essai 7j expiré", "7-day trial expired")
        : isEn
        ? `7-day trial (${trialDaysRemaining}d left)`
        : `Essai 7 jours (${trialDaysRemaining}j restants)`,
      features: isEn
        ? [
            "Free access for 7 days",
            "1 local touch POS register (100% Offline)",
            "100 sales per month",
            "Debt ledger (max 10 customers)",
            "Excel (CSV) & PDF accounting export",
            "Pending invoices & Tabs",
            "Plan payment required after 7 days",
          ]
        : [
            "Accessible gratuitement pendant 7 jours",
            "1 Caisse tactile locale (100% Hors-ligne)",
            "100 ventes par mois",
            "Carnet de dettes (max 10 clients)",
            "Export comptable Excel (CSV) & PDF",
            "Factures en attente & Additions",
            "Paiement d'un forfait requis après 7 jours",
          ],
      color: isTrialExpired ? "border-rose-300 bg-rose-50/20" : "border-slate-200",
      btnColor: isTrialExpired ? "bg-slate-300 text-slate-500 cursor-not-allowed" : "bg-slate-800 text-white hover:bg-slate-700",
    },
    {
      id: "BASIC" as SubscriptionPlan,
      name: t("Commerçant Basic", "Merchant Basic"),
      priceInfo: getPlanPriceInfo("BASIC", displayCurrency),
      badge: t("Accessible & Efficace", "Accessible & Efficient"),
      popular: false,
      features: isEn
        ? [
            "1,000 sales per month",
            "Bulk item creation (quick grid)",
            "Up to 10 Registers & Cashiers (PIN)",
            "Debt ledger (100 customers)",
            "1-click WhatsApp reminders",
            "Continuous automatic Cloud backup",
            "Daily register closing (Z-Report)",
            "Full accounting report exports",
          ]
        : [
            "1 000 ventes par mois",
            "Création d'articles en masse (grille rapide)",
            "Jusqu'à 10 Caisses & Caissiers (PIN)",
            "Carnet de dettes (100 clients)",
            "Relances WhatsApp en 1 clic",
            "Sauvegarde Cloud automatique continue",
            "Clôture de caisse quotidienne (Ticket Z)",
            "Export des rapports comptables complets",
          ],
      color: "border-emerald-400 bg-emerald-50/20",
      btnColor: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30",
    },
    {
      id: "PRO" as SubscriptionPlan,
      name: t("Commerçant Pro", "Merchant Pro"),
      priceInfo: getPlanPriceInfo("PRO", displayCurrency),
      badge: t("Le plus populaire", "Most Popular"),
      popular: true,
      features: isEn
        ? [
            "Unlimited sales & registers (no quota)",
            "Bulk item creation & quick grid",
            "Unlimited registers & cashiers (dedicated PIN)",
            "Unlimited customer debt ledger",
            "Custom Balance Sheet & A4 Tax Summary",
            "Dynamic Pricing (Karaoke Night & Promos)",
            "Pending invoices & Waiter tabs",
            "Date filters & Staff ranking",
            "Live net margin & profit calculation",
            "Remote manager supervision on smartphone",
            "Continuous Cloud backup & advanced Z-Report",
          ]
        : [
            "Ventes et caisse illimitées (sans quota)",
            "Création d'articles en masse & grille rapide",
            "Caisses et caissiers illimités (PIN dédié)",
            "Carnet de dettes clients illimité",
            "Bilan Personnalisé & Synthèse Fiscale A4",
            "Tarifs Dynamiques (Soirée Karaoké & Promos)",
            "Factures en attente & Additions serveurs",
            "Filtres de dates & Classement du personnel",
            "Calcul des marges nettes & bénéfice en direct",
            "Supervision gérant à distance sur smartphone",
            "Sauvegarde Cloud continue & Ticket Z avancé",
          ],
      color: "border-blue-500 ring-2 ring-blue-500/20 shadow-xl",
      btnColor: "bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/30",
    },
    {
      id: "BUSINESS" as SubscriptionPlan,
      name: t("Business Multi-Magasins", "Business Multi-Store"),
      priceInfo: getPlanPriceInfo("BUSINESS", displayCurrency),
      badge: t("Réseaux & Dépôts", "Networks & Warehouses"),
      features: isEn
        ? [
            "Everything in the Pro plan included",
            "Multi-Stores & Warehouses (up to 10)",
            "Payroll Management & Payslips",
            "Staff Leave & Absence Management",
            "Consolidated Custom Balance Sheet & A4 Tax Return",
            "Trackable inter-store stock transfers",
            "Dedicated store managers with PIN",
            "Real-time network consolidation",
            "Dedicated priority WhatsApp tech support",
          ]
        : [
            "Tout le forfait Pro inclus",
            "Multi-Commerces & Dépôts (jusqu'à 10)",
            "Gestion de la Paie & Bulletins de Salaire",
            "Gestion des Congés & Absences personnel",
            "Bilan Personnalisé consolidé & Déclaration A4",
            "Transferts de stocks inter-magasins traçables",
            "Gérants de boutiques dédiés avec PIN",
            "Consolidation réseau en temps réel",
            "Support technique prioritaire WhatsApp dédié",
          ],
      color: "border-indigo-500",
      btnColor: "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/30",
    },
  ];

  const comparisonFeatures = [
    {
      title: t("Limite de ventes mensuelles", "Monthly sales limit"),
      free: t("100 ventes", "100 sales"),
      basic: t("1 000 ventes", "1,000 sales"),
      pro: t("Illimité", "Unlimited"),
      biz: t("Illimité", "Unlimited"),
    },
    { title: t("Création d'articles en masse (grille rapide)", "Bulk item creation (quick grid)"), free: false, basic: true, pro: true, biz: true },
    {
      title: t("Nombre de caisses & caissiers", "Number of registers & cashiers"),
      free: t("1 caisse", "1 register"),
      basic: t("10 caisses", "10 registers"),
      pro: t("Illimité", "Unlimited"),
      biz: t("Illimité", "Unlimited"),
    },
    {
      title: t("Carnet de dettes clients", "Customer debt ledger"),
      free: t("10 clients", "10 customers"),
      basic: t("100 clients", "100 customers"),
      pro: t("Illimité", "Unlimited"),
      biz: t("Illimité", "Unlimited"),
    },
    { title: t("Factures en attente & Additions serveurs", "Pending invoices & Waiter tabs"), free: true, basic: true, pro: true, biz: true },
    { title: t("Export comptable Excel (CSV) & PDF", "Excel (CSV) & PDF accounting export"), free: true, basic: true, pro: true, biz: true },
    { title: t("Relances WhatsApp intelligentes", "Smart WhatsApp reminders"), free: false, basic: true, pro: true, biz: true },
    { title: t("Sauvegarde Cloud automatique continue", "Continuous automatic Cloud backup"), free: false, basic: true, pro: true, biz: true },
    { title: t("Clôture de caisse journalière (Ticket Z)", "Daily register closing (Z-Report)"), free: false, basic: true, pro: true, biz: true },
    { title: t("Calcul des marges & bénéfice net en direct", "Live margin & net profit calculation"), free: false, basic: false, pro: true, biz: true },
    { title: t("Supervision Gérant sur smartphone", "Manager supervision on smartphone"), free: false, basic: false, pro: true, biz: true },
    { title: t("Bilan Personnalisé & Synthèse Fiscale Déclarative", "Custom Balance Sheet & Tax Summary"), free: false, basic: false, pro: true, biz: true },
    { title: t("Moteur Tarifs Dynamiques (Soirée Karaoké & Promos)", "Dynamic Pricing Engine (Karaoke Night & Promos)"), free: false, basic: false, pro: true, biz: true },
    {
      title: t("Multi-Commerces & Dépôts connectés", "Connected Multi-Stores & Warehouses"),
      free: t("1 seul", "1 only"),
      basic: t("1 seul", "1 only"),
      pro: t("1 seul", "1 only"),
      biz: t("Jusqu'à 10 points", "Up to 10 locations"),
    },
    { title: t("Transferts de stock inter-magasins", "Inter-store stock transfers"), free: false, basic: false, pro: false, biz: true },
    { title: t("Gestion de la Paie & Bulletins de Salaire", "Payroll & Payslips Management"), free: false, basic: false, pro: false, biz: true },
    { title: t("Gestion des Congés & Absences Personnel", "Staff Leave & Absence Management"), free: false, basic: false, pro: false, biz: true },
    {
      title: t("Support prioritaire WhatsApp", "Priority WhatsApp support"),
      free: t("Communautaire", "Community"),
      basic: "Standard",
      pro: t("Prioritaire", "Priority"),
      biz: t("Dédié VIP", "Dedicated VIP"),
    },
  ];

  const handleOpenPayment = (plan: SubscriptionPlan) => {
    if (plan === currentPlan && !isCancelled) return;
    if (plan === "FREE") {
      if (isTrialExpired) {
        alert(t("Votre période d'essai gratuit de 7 jours est expirée. Le paiement d'un forfait (Basic, Pro ou Business) est requis pour continuer.", "Your 7-day free trial has expired. Payment for a plan (Basic, Pro, or Business) is required to continue."));
        return;
      }
      updateTenantPlan("FREE");
      setSuccessToast(
        isEn
          ? `You are on the Discovery plan (${trialDaysRemaining} trial days remaining).`
          : `Vous êtes sur le forfait Découverte (${trialDaysRemaining} jours d'essai restants).`
      );
      setTimeout(() => setSuccessToast(null), 4000);
      return;
    }
    setSelectedPlanToBuy(plan);
  };

  const handleConfirmCancel = async () => {
    setIsCancelling(true);
    const res = await cancelSubscription();
    setIsCancelling(false);
    setIsCancelModalOpen(false);
    if (res.success) {
      setSuccessToast(res.message);
      setTimeout(() => setSuccessToast(null), 4000);
    } else {
      alert(res.message);
    }
  };

  if (!isOwner) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-100 min-h-[60vh]">
        <div className="max-w-md w-full p-6 bg-white rounded-3xl border border-slate-200 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">{t("Accès Réservé au Propriétaire", "Owner Access Only")}</h3>
          <p className="text-xs text-slate-500">
            {t("La gestion des forfaits et abonnements est réservée au Propriétaire du compte.", "Plan and subscription management is restricted to the Account Owner.")}
          </p>
          <Link
            href="/pos"
            className="inline-block py-2.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 transition-all"
          >
            {t("Retourner à la Caisse", "Back to POS")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12 font-sans">
      {/* Toast */}
      {successToast && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl text-xs font-bold shadow-2xl flex items-center gap-2 animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-200" />
          <span>{successToast}</span>
        </div>
      )}

      {/* ⚠️ Alerte Persistante : Essai 7 Jours Expiré & Paiement Requis */}
      {isTrialExpired && (
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 text-white shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in slide-in-from-top duration-300 border border-rose-400/30">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-black uppercase tracking-wider">
              <AlertTriangle className="w-4 h-4 text-amber-300" />
              <span>{t("Période d'Essai de 7 Jours Expirée", "7-Day Free Trial Expired")}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black">
              {t("Accès Caisse Bloqué — Paiement d'un Forfait Obligatoire", "Register Access Blocked — Plan Payment Required")}
            </h3>
            <p className="text-xs text-rose-100 max-w-2xl leading-relaxed">
              {isEn ? (
                <>
                  Your business <b>{tenant?.name}</b> has reached the 7-day free trial limit. To immediately reactivate your touch POS, payments, and inventory management, please pay for your plan via Mobile Money below.
                </>
              ) : (
                <>
                  Votre commerce <b>{tenant?.name}</b> a atteint la limite des 7 jours d&apos;essai gratuit. Pour réactiver immédiatement votre caisse tactile, vos encaissements et la gestion de vos stocks, veuillez régler votre forfait par Mobile Money ci-dessous.
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setSelectedPlanToBuy("PRO")}
            className="px-6 py-3.5 rounded-2xl bg-white text-rose-950 hover:bg-rose-50 font-black text-xs shadow-lg shrink-0 flex items-center gap-2 transition-all touch-press"
          >
            <span>{t("Activer le Forfait Pro (Recommandé)", "Activate Pro Plan (Recommended)")}</span>
            <ArrowRight className="w-4 h-4 text-rose-600" />
          </button>
        </div>
      )}

      {/* Onboarding Requirement Banner */}
      {isRequired && (
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in slide-in-from-top duration-300">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-white text-xs font-black uppercase tracking-wider">
              <Crown className="w-4 h-4 text-amber-300" />
              <span>{t("Dernière étape : Activation de votre Forfait", "Final step: Activate your Plan")}</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black">
              {t("Règlement du Forfait", "Plan Payment")}{" "}
              {planParam === "BASIC"
                ? t("Commerçant Basic", "Merchant Basic")
                : planParam === "PRO"
                ? t("Commerçant Pro", "Merchant Pro")
                : planParam === "BUSINESS"
                ? t("Business Multi-Magasins", "Business Multi-Store")
                : t("Sélectionné", "Selected")}
            </h3>
            <p className="text-xs text-blue-100 max-w-2xl leading-relaxed">
              {t("Votre compte a été vérifié par SMS avec succès ! Pour débloquer l'accès complet à votre caisse tactile et à votre tableau de bord, veuillez régler votre forfait par Mobile Money.", "Your account has been verified by SMS! To unlock full access to your touch POS and dashboard, please pay for your plan via Mobile Money.")}
            </p>
          </div>

          <button
            type="button"
            onClick={() => planParam && setSelectedPlanToBuy(planParam)}
            className="px-6 py-3.5 rounded-2xl bg-white text-blue-950 hover:bg-blue-50 font-black text-xs shadow-lg shrink-0 flex items-center gap-2 transition-all touch-press"
          >
            <span>{t("Payer maintenant", "Pay now")}</span>
            <ArrowRight className="w-4 h-4 text-blue-600" />
          </button>
        </div>
      )}

      {/* Current Subscription Status Card */}
      {(() => {
        const latestSubscription = allSubscriptions[0] || null;
        
        let durationMonths = 1;
        if (latestSubscription?.periodStart && latestSubscription?.periodEnd) {
          const s = new Date(latestSubscription.periodStart).getTime();
          const e = new Date(latestSubscription.periodEnd).getTime();
          const days = Math.round((e - s) / (1000 * 60 * 60 * 24));
          durationMonths = Math.max(1, Math.round(days / 30));
        }

        const expiryDate = tenant?.planExpiresAt
          ? new Date(tenant.planExpiresAt)
          : latestSubscription?.periodEnd
          ? new Date(latestSubscription.periodEnd)
          : null;

        const daysRemaining = expiryDate
          ? Math.max(0, Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
          : null;

        const isManualOffPlatform =
          latestSubscription?.paymentMethod === "CASH" ||
          latestSubscription?.transactionId?.startsWith("FAC-SUB") ||
          latestSubscription?.transactionId?.startsWith("MANUAL");

        const isLatestFree = latestSubscription ? Number(latestSubscription.amount || 0) === 0 : currentPlan === "FREE";

        return (
          <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-700/60 relative overflow-hidden space-y-6">
            <div className="absolute right-0 top-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 text-xs font-black">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t("Abonnement Micro-ERP Actif", "Active Micro-ERP Subscription")}</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-3">
                  <span>{t("Forfait Actuel :", "Current Plan:")}</span>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-300">
                    {currentPlan === "FREE" && t("Découverte (Gratuit)", "Discovery (Free)")}
                    {currentPlan === "BASIC" && t("Commerçant Basic", "Merchant Basic")}
                    {currentPlan === "PRO" && t("Commerçant Pro", "Merchant Pro")}
                    {currentPlan === "BUSINESS" && t("Business Multi-Magasins", "Business Multi-Store")}
                  </span>
                </h1>

                <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                  {t("Boutique :", "Store:")} <b>{tenant?.name || t("Votre Boutique", "Your Store")}</b> • {t("Devise principale :", "Primary currency:")} <b>{displayCurrency}</b>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {latestSubscription && (
                  <button
                    type="button"
                    onClick={() => setSelectedInvoiceSubscription(latestSubscription)}
                    className="px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-600/30 flex items-center gap-2 transition-all touch-press"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{t("Voir ma Facture d'Abonnement", "View Subscription Invoice")}</span>
                  </button>
                )}

                {isPaidPlan && !isCancelled && (
                  <button
                    type="button"
                    onClick={() => setIsCancelModalOpen(true)}
                    className="px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white text-xs font-bold border border-white/10 transition-all"
                  >
                    {t("Résilier l'abonnement", "Cancel Subscription")}
                  </button>
                )}

                {isCancelled && (
                  <span className="px-3.5 py-1.5 rounded-2xl bg-rose-500/20 border border-rose-400/30 text-rose-300 text-xs font-bold">
                    {t("Résiliation programmée en fin de période", "Cancellation scheduled at end of period")}
                  </span>
                )}
              </div>
            </div>

            {/* Subscription Breakdown Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-700/60 relative z-10">
              {/* 1. Amount & Months */}
              <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">
                  {t("Montant & Durée Réglés", "Amount & Duration Paid")}
                </span>
                <div className="text-base font-black text-white flex items-center gap-2">
                  {latestSubscription ? (
                    isLatestFree ? (
                      <span className="text-amber-300 font-mono">0 {displayCurrency} ({t("Offert", "Free")})</span>
                    ) : (
                      <span className="text-emerald-400 font-mono">
                        {Number(latestSubscription.amount || 0).toLocaleString(isEn ? "en-US" : "fr-FR")} {latestSubscription.currency || displayCurrency}
                      </span>
                    )
                  ) : (
                    <span className="text-slate-300">0 {displayCurrency}</span>
                  )}
                  <span className="text-xs font-medium text-slate-400">
                    • {latestSubscription ? `${durationMonths} ${t("mois", "mo")}` : t("Permanent", "Permanent")}
                  </span>
                </div>
              </div>

              {/* 2. Mode of Payment */}
              <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">
                  {t("Canal de Règlement", "Payment Channel")}
                </span>
                <div className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>
                    {isManualOffPlatform
                      ? t("Paiement direct (Hors PawaPay)", "Direct payment (Outside PawaPay)")
                      : latestSubscription?.paymentMethod || t("Formule Standard", "Standard Plan")}
                  </span>
                </div>
              </div>

              {/* 3. Expiry Date */}
              <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/60 space-y-1">
                <span className="text-[11px] font-bold text-slate-400 block uppercase tracking-wider">
                  {t("Échéance du Forfait", "Plan Expiration")}
                </span>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    {expiryDate
                      ? expiryDate.toLocaleDateString(isEn ? "en-US" : "fr-FR", { day: "2-digit", month: "long", year: "numeric" })
                      : t("Accès illimité", "Unlimited access")}
                  </span>
                </div>
                {daysRemaining !== null && (
                  <div className="text-[11px] text-emerald-400 font-semibold">
                    {daysRemaining > 0
                      ? isEn
                        ? `⏳ ${daysRemaining} days remaining`
                        : `⏳ ${daysRemaining} jours restants`
                      : t("⚠️ Forfait expiré", "⚠️ Plan expired")}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 🎁 PROGRAMME D'AFFILIATION & MOIS GRATUITS BANNER */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-amber-950 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white/25 backdrop-blur-md flex items-center justify-center text-amber-950 font-black shrink-0 shadow-xs">
            <Gift className="w-6 h-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/30 text-[10px] font-black uppercase tracking-wider mb-1">
              <Sparkles className="w-3 h-3 text-amber-950" />
              <span>{t("Autofinancement 100% Gratuit", "100% Free Self-Funding")}</span>
            </div>
            <h4 className="text-base sm:text-lg font-black text-amber-950">
              {t("Gagnez des Mois Gratuits en Parrainant d'autres Commerçants", "Earn Free Months by Referring Other Merchants")}
            </h4>
            <p className="text-xs text-amber-900/90 font-medium">
              {t("Chaque filleul actif prolonge votre abonnement et débloque des récompenses Mobile Money PawaPay.", "Each active referral extends your subscription and unlocks PawaPay Mobile Money rewards.")}
            </p>
          </div>
        </div>

        <Link
          href="/affiliate"
          className="px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-md shrink-0 flex items-center gap-2 transition-all"
        >
          <span>{t("Voir mon Espace Affiliation", "View my Affiliate Space")}</span>
          <ArrowRight className="w-4 h-4 text-amber-400" />
        </Link>
      </div>

      {/* ========================================================= */}
      {/* 📜 HISTORIQUE DES PAIEMENTS & SOUSCRIPTIONS EFFECTUÉS */}
      {/* ========================================================= */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-slate-900">
                {t("Historique de vos Paiements & Factures d'Abonnement", "Payment History & Subscription Invoices")}
              </h3>
              <p className="text-xs text-slate-500">
                {t("Retrouvez toutes vos factures acquittées, règlements Mobile Money et activations manuelles.", "Find all your paid invoices, Mobile Money payments, and manual activations.")}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              if (tenant?.id) {
                const token = typeof window !== "undefined" ? localStorage.getItem("kuettu_session_token") : null;
                const headers: Record<string, string> = {};
                if (token) headers["Authorization"] = `Bearer ${token}`;
                fetch(`/api/v1/payments/subscriptions`, { headers, credentials: "include" })
                  .then((res) => res.json())
                  .then((d) => d.success && setCloudSubscriptions(d.subscriptions));
              }
            }}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-bold flex items-center gap-1.5 transition-colors"
            title={t("Actualiser l'historique", "Refresh history")}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingHistory ? "animate-spin text-blue-600" : ""}`} />
            <span>{t("Actualiser", "Refresh")}</span>
          </button>
        </div>

        {allSubscriptions.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
            <h4 className="text-xs font-bold text-slate-700">{t("Aucun paiement enregistré pour l'instant", "No payments recorded yet")}</h4>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              {t("Lorsque vous effectuez un paiement par Mobile Money ou qu'un forfait est activé par l'administrateur, votre facture officielle s'affichera ici.", "When you make a Mobile Money payment or a plan is activated by the administrator, your official invoice will appear here.")}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-3">{t("Date", "Date")}</th>
                  <th className="py-3 px-3">{t("Forfait Activé", "Activated Plan")}</th>
                  <th className="py-3 px-3">{t("Montant Réglé", "Amount Paid")}</th>
                  <th className="py-3 px-3">{t("Canal & Mode", "Channel & Method")}</th>
                  <th className="py-3 px-3">{t("Réf. Facture", "Invoice Ref")}</th>
                  <th className="py-3 px-3">{t("Échéance", "Period")}</th>
                  <th className="py-3 px-3 text-center">{t("Statut", "Status")}</th>
                  <th className="py-3 px-3 text-right">{t("Facture", "Invoice")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allSubscriptions.map((sub, idx) => {
                  const dateStr = sub.createdAt
                    ? new Date(sub.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "—";

                  const startStr = sub.periodStart
                    ? new Date(sub.periodStart).toLocaleDateString(isEn ? "en-US" : "fr-FR", { day: "2-digit", month: "short" })
                    : "—";

                  const endStr = sub.periodEnd
                    ? new Date(sub.periodEnd).toLocaleDateString(isEn ? "en-US" : "fr-FR", { day: "2-digit", month: "short", year: "numeric" })
                    : "—";

                  // Duration in months
                  const s = sub.periodStart ? new Date(sub.periodStart).getTime() : 0;
                  const e = sub.periodEnd ? new Date(sub.periodEnd).getTime() : 0;
                  const months = s && e ? Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24 * 30))) : 1;

                  const planLabel =
                    sub.plan === "BASIC"
                      ? t("Commerçant Basic", "Merchant Basic")
                      : sub.plan === "PRO"
                      ? t("Commerçant Pro", "Merchant Pro")
                      : sub.plan === "BUSINESS"
                      ? t("Business Multi-Magasins", "Business Multi-Store")
                      : t("Découverte", "Discovery");

                  const isSubFree = Number(sub.amount || 0) === 0;

                  return (
                    <tr key={sub.id || idx} className="hover:bg-slate-50/70 transition-colors">
                      {/* Date */}
                      <td className="py-3.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{dateStr}</span>
                        </div>
                      </td>

                      {/* Plan */}
                      <td className="py-3.5 px-3">
                        <span className="font-bold text-slate-900 block">{planLabel}</span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {months} {t("mois", "mo")} ({months * 30}{t("j", "d")})
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-3.5 px-3 font-mono font-black text-slate-900 whitespace-nowrap">
                        {isSubFree ? (
                          <span className="text-amber-600 font-bold">0 {sub.currency || "CDF"} ({t("Offert", "Free")})</span>
                        ) : (
                          `${Number(sub.amount || 0).toLocaleString(isEn ? "en-US" : "fr-FR")} ${sub.currency || "CDF"}`
                        )}
                      </td>

                      {/* Operator */}
                      <td className="py-3.5 px-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-200">
                          <Smartphone className="w-3 h-3 text-blue-600" />
                          <span>
                            {sub.paymentMethod === "CASH"
                              ? t("Manuel (Hors PawaPay)", "Manual (Outside PawaPay)")
                              : sub.paymentMethod || "Mobile Money"}
                          </span>
                        </span>
                      </td>

                      {/* Ref */}
                      <td className="py-3.5 px-3 font-mono text-[11px] text-slate-500">
                        <span className="truncate max-w-[130px] block font-bold" title={sub.transactionId}>
                          {sub.transactionId || `FAC-SUB-${sub.id.slice(0, 6)}`}
                        </span>
                      </td>

                      {/* Period */}
                      <td className="py-3.5 px-3 text-slate-600 text-[11px] whitespace-nowrap">
                        {t("Du", "From")} <b>{startStr}</b> {t("au", "to")} <b>{endStr}</b>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{t("Acquitté", "Paid")}</span>
                        </span>
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedInvoiceSubscription(sub)}
                          className="py-1.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1.5 ml-auto transition-colors"
                          title={t("Consulter et imprimer la facture", "View and print invoice")}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{t("Facture", "Invoice")}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pricing Header */}
      <div className="text-center max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold mb-2">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{t("Abonnement SaaS Kuettu Global POS", "Kuettu Global POS SaaS Subscription")}</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
          {t("Forfaits Clairs & Paiements Mobile Money Directs", "Clear Plans & Direct Mobile Money Payments")}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          {isEn ? (
            <>
              Pay instantly via <b>M-Pesa</b>, <b>Airtel Money</b>, <b>Orange Money</b>, <b>MTN MoMo</b> or <b>Wave</b> in your local currency.
            </>
          ) : (
            <>
              Payez instantanément par <b>M-Pesa</b>, <b>Airtel Money</b>, <b>Orange Money</b>, <b>MTN MoMo</b> ou <b>Wave</b> selon votre devise locale.
            </>
          )}
        </p>

        {/* Controls: Billing Cycle & Currency Switcher */}
        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          {/* Billing Cycle Pill */}
          <div className="inline-flex items-center p-1 rounded-2xl border bg-slate-100 border-slate-200">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                billingCycle === "monthly"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t("Paiement Mensuel", "Monthly Billing")}
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("annual")}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                billingCycle === "annual"
                  ? "bg-emerald-600 text-white font-black shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{t("Annuel", "Annual")}</span>
              <span className="text-[10px] bg-emerald-950 text-emerald-300 px-1.5 py-0.5 rounded-full font-bold">
                {t("2 mois offerts", "2 months free")}
              </span>
            </button>
          </div>

          {/* Currency Switcher */}
          <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-2xl text-xs font-bold">
            {[
              { code: "CDF", label: "🇨🇩 FC" },
              { code: "USD", label: "🇺🇸 $" },
              { code: "XOF", label: "🇸🇳/🇨🇮 XOF" },
              { code: "XAF", label: "🇨🇲/🇬🇦 XAF" },
              { code: "GNF", label: "🇬🇳 FG" },
            ].map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setDisplayCurrency(c.code)}
                className={`px-3 py-2 rounded-xl transition-all ${
                  displayCurrency === c.code
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Pricing Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {plans.map((p) => {
          const isCurrent = currentPlan === p.id && !isCancelled;
          const isAnnual = billingCycle === "annual";
          const amount = p.priceInfo?.amount || 0;
          const displayPrice =
            p.id === "FREE"
              ? (p.priceInfo?.formatted || t("Gratuit", "Free"))
              : isAnnual
              ? `${(amount * 10).toLocaleString(isEn ? "en-US" : "fr-FR")} ${displayCurrency || "CDF"}`
              : (p.priceInfo?.formatted || `${amount} ${displayCurrency || "CDF"}`);

          return (
            <div
              key={p.id}
              className={`bg-white rounded-3xl p-6 border-2 transition-all flex flex-col justify-between relative shadow-sm hover:shadow-xl ${p.color}`}
            >
              {p.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full shadow-md flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-300" />
                  <span>{t("Recommandé", "Recommended")}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    {p.badge}
                  </span>
                  {isCurrent && (
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      {t("Actif", "Active")}
                    </span>
                  )}
                </div>

                <h3 className="text-xl font-black text-slate-900">{p.name}</h3>

                <div className="mt-3 mb-6">
                  <div className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
                    {displayPrice}
                  </div>
                  <span className="text-xs text-slate-400 block mt-0.5">
                    {p.id === "FREE"
                      ? isTrialExpired
                        ? t("Essai 7 jours expiré", "7-day trial expired")
                        : t("Essai gratuit 7 jours", "7-day free trial")
                      : isAnnual
                      ? t("Facturé chaque année (2 mois offerts)", "Billed annually (2 months free)")
                      : t("Facturé chaque mois", "Billed monthly")}
                  </span>
                </div>

                <div className="space-y-2.5 pt-4 border-t border-slate-100">
                  {p.features.map((feat, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                      <Check className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleOpenPayment(p.id)}
                  disabled={isCurrent || (p.id === "FREE" && isTrialExpired)}
                  className={`w-full py-3 px-4 rounded-2xl font-black text-xs transition-all touch-press flex items-center justify-center gap-1.5 shadow-md ${
                    isCurrent
                      ? "bg-slate-100 text-slate-400 cursor-default shadow-none"
                      : p.id === "FREE" && isTrialExpired
                      ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                      : p.btnColor
                  }`}
                >
                  {isCurrent ? (
                    <span>{t("Forfait Actuel", "Current Plan")}</span>
                  ) : p.id === "FREE" && isTrialExpired ? (
                    <span>{t("Essai 7j Expiré", "7-Day Trial Expired")}</span>
                  ) : (
                    <>
                      <span>{t("Choisir", "Choose")} {p.name}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Feature Comparison Table */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <div>
          <h3 className="text-lg sm:text-xl font-black text-slate-900">
            {t("Comparatif Détaillé des Fonctionnalités", "Detailed Feature Comparison")}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {t("Comparez en détail ce que chaque forfait apporte à la gestion de votre commerce.", "Compare in detail what each plan brings to managing your business.")}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">{t("Fonctionnalité", "Feature")}</th>
                <th className="py-3 px-3 text-center">{t("Découverte (0 FC)", "Discovery (0 FC)")}</th>
                <th className="py-3 px-3 text-center">{t("Basic (15 000 FC)", "Basic (15,000 FC)")}</th>
                <th className="py-3 px-3 text-center text-blue-600 bg-blue-50/50 rounded-t-xl">{t("Pro (30 000 FC)", "Pro (30,000 FC)")}</th>
                <th className="py-3 px-3 text-center text-indigo-600 bg-indigo-50/50 rounded-t-xl">{t("Business (100 000 FC)", "Business (100,000 FC)")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparisonFeatures.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-2.5 px-4 font-bold text-slate-800">{row.title}</td>

                  {/* Free */}
                  <td className="py-2.5 px-3 text-center text-slate-600">
                    {typeof row.free === "boolean" ? (
                      row.free ? <Check className="w-4 h-4 text-emerald-600 mx-auto" /> : <X className="w-4 h-4 text-slate-300 mx-auto" />
                    ) : (
                      <span>{row.free}</span>
                    )}
                  </td>

                  {/* Basic */}
                  <td className="py-2.5 px-3 text-center text-slate-700 font-medium">
                    {typeof row.basic === "boolean" ? (
                      row.basic ? <Check className="w-4 h-4 text-emerald-600 mx-auto" /> : <X className="w-4 h-4 text-slate-300 mx-auto" />
                    ) : (
                      <span>{row.basic}</span>
                    )}
                  </td>

                  {/* Pro */}
                  <td className="py-2.5 px-3 text-center bg-blue-50/20 font-bold text-blue-900">
                    {typeof row.pro === "boolean" ? (
                      row.pro ? <Check className="w-4 h-4 text-blue-600 mx-auto" /> : <X className="w-4 h-4 text-slate-300 mx-auto" />
                    ) : (
                      <span>{row.pro}</span>
                    )}
                  </td>

                  {/* Business */}
                  <td className="py-2.5 px-3 text-center bg-indigo-50/20 font-bold text-indigo-800">
                    {typeof row.biz === "boolean" ? (
                      row.biz ? <Check className="w-4 h-4 text-indigo-600 mx-auto" /> : <X className="w-4 h-4 text-slate-300 mx-auto" />
                    ) : (
                      <span>{row.biz}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* PawaPay Payment Modal */}
      {selectedPlanToBuy && (
        <PawaPayModal
          isOpen={Boolean(selectedPlanToBuy)}
          onClose={() => {
            setSelectedPlanToBuy(null);
            if (isRequired) {
              window.location.href = "/pos";
            }
          }}
          plan={selectedPlanToBuy}
          billingCycle={billingCycle}
          onSuccess={() => {
            setSelectedPlanToBuy(null);
            setSuccessToast(
              isEn
                ? `Congratulations! Your ${selectedPlanToBuy} (${billingCycle === "annual" ? "Annual" : "Monthly"}) plan is now active.`
                : `Félicitations ! Votre forfait ${selectedPlanToBuy} (${billingCycle === "annual" ? "Annuel" : "Mensuel"}) est désormais actif.`
            );
            setTimeout(() => {
              window.location.href = "/pos";
            }, 1200);
          }}
        />
      )}

      {/* Cancel Subscription Confirmation Modal */}
      {isCancelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white max-w-sm w-full rounded-3xl p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="font-extrabold text-slate-900 text-lg">{t("Résilier votre abonnement ?", "Cancel your subscription?")}</h3>
              <p className="text-xs text-slate-500 mt-1">
                {t("Votre accès aux fonctionnalités avancées restera valide jusqu'à la fin de votre période payée, puis votre boutique basculera sur le forfait Gratuit.", "Your access to advanced features will remain valid until the end of your paid period, then your store will switch to the Free plan.")}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50"
              >
                {t("Garder mon forfait", "Keep my plan")}
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleConfirmCancel}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
              >
                {isCancelling ? t("Résiliation...", "Cancelling...") : t("Confirmer l'arrêt", "Confirm cancellation")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subscription Invoice Modal */}
      <SubscriptionInvoiceModal
        subscription={selectedInvoiceSubscription}
        tenant={tenant}
        isOpen={!!selectedInvoiceSubscription}
        onClose={() => setSelectedInvoiceSubscription(null)}
      />
    </div>
  );
}

export default function BillingPage() {
  const { t } = useLanguage();
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center space-y-3">
          <RefreshCw className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-xs font-bold">{t("Chargement des forfaits...", "Loading plans...")}</p>
        </div>
      }
    >
      <BillingPageContent />
    </Suspense>
  );
}
