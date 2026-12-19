"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/auth-context";
import { useSync } from "@/lib/sync/sync-context";
import LoginPage from "./auth/login/page";
import PosInteractiveMockup from "@/components/landing/pos-interactive-mockup";
import PosStockShowcase from "@/components/landing/pos-stock-showcase";
import RevealOnScroll from "@/components/landing/reveal-on-scroll";
import LandingFooter from "@/components/landing/landing-footer";
import ScrollMediaFrame3D from "@/components/landing/media/ScrollMediaFrame3D";
import OptimizedWorkflowVideo from "@/components/landing/media/OptimizedWorkflowVideo";
import { WORKFLOW_VIDEOS } from "@/config/landing-media";
import { useMotionCapabilities } from "@/hooks/use-reduced-motion";
import { useLenisGsap } from "@/hooks/use-lenis-gsap";
import { useLanguage } from "@/lib/i18n/language-context";

const HeroAmbient3D = dynamic(
  () => import("@/components/landing/three/HeroAmbient3D"),
  { ssr: false }
);
const Dynamic3DGallery = dynamic(
  () => import("@/components/landing/three/Dynamic3DGallery"),
  { ssr: false }
);
import {
  Store,
  ShoppingCart,
  BookOpen,
  Package,
  TrendingUp,
  MessageCircle,
  WifiOff,
  Cloud,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Smartphone,
  ShieldCheck,
  Zap,
  Users,
  Coins,
  Check,
  ChevronRight,
  ChevronDown,
  Crown,
  PlayCircle,
  DollarSign,
  Building,
  HelpCircle,
  Lock,
  Layers,
  Award,
  RefreshCw,
  Clock,
  Printer,
  ShieldAlert,
  Flame,
  ArrowRightLeft,
  Receipt,
  FileSpreadsheet,
  Barcode,
  Laptop,
  CheckCheck,
} from "lucide-react";

export default function LandingPage() {
  const router = useRouter();
  const { user, tenant, isOwner, isAuthenticated, isLoading } = useAuth();
  const { formatMoney } = useSync();
  const { t, isEn } = useLanguage();
  const [isNativeApp, setIsNativeApp] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && Boolean((window as any).Capacitor?.isNativePlatform?.())) {
      setIsNativeApp(true);
      if (!isLoading && isAuthenticated) {
        router.replace("/pos");
      }
    }
  }, [isAuthenticated, isLoading, router]);

  // State for active FAQ accordion items
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const landingContainerRef = useRef<HTMLDivElement>(null);
  const { prefersReducedMotion } = useMotionCapabilities();
  const { scrollProgressRef } = useLenisGsap({
    enabled: !prefersReducedMotion && !isNativeApp,
    containerRef: landingContainerRef,
  });

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  if (isNativeApp) {
    if (isLoading) {
      return (
        <div className="flex-1 min-h-[calc(100vh-61px)] flex flex-col items-center justify-center bg-slate-900 text-white">
          <div className="flex flex-col items-center gap-3">
            <img
              src="/images/logo.png"
              alt="Kuettu Global POS"
              className="h-12 w-auto object-contain animate-pulse"
            />
            <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        </div>
      );
    }
    return <LoginPage />;
  }

  const faqs = isEn
    ? [
      {
        question: "Does the app really work without an Internet connection?",
        answer:
          "Yes, 100%! Kuettu Global POS is built with advanced offline-first technology. You can ring up sales, register new customers, add products, and manage your debt ledger all day without Internet or continuous electricity. Network outages never stop your register.",
      },
      {
        question: "What happens when the Internet connection comes back?",
        answer:
          "As soon as your phone, tablet, or computer connects to 3G/4G or Wi-Fi, Kuettu Global POS automatically and transparently syncs all recorded transactions to our secure Cloud servers. Your data is backed up and remotely accessible by the owner with zero manual effort.",
      },
      {
        question: "How does 1-click WhatsApp debt reminder work?",
        answer:
          "With a single tap on a customer's profile in the Debt Ledger, Kuettu generates a pre-filled WhatsApp message with the customer's name, exact balance owed in Congolese Francs or US Dollars, and the debt date. Choose from 3 templates: Polite, Standard Reminder, or Urgent.",
      },
      {
        question: "Is my data safe if my device is stolen or broken?",
        answer:
          "Yes. Once a Cloud sync has taken place, all your data (products, sales, debts, history) is encrypted and backed up on our servers. If you lose a device, simply sign in on another phone or computer with your account to restore everything instantly.",
      },
      {
        question: "Can I create cashier accounts without exposing my purchase margins?",
        answer:
          "Absolutely. You can create as many cashier profiles as needed with simple 4-digit PIN codes. Cashiers only have access to the sales and checkout screen, and can never see your purchase prices, profit margins, or owner financial reports.",
      },
      {
        question: "How does Multi-Store mode (Business Plan) work?",
        answer:
          "The Business plan lets you create and manage multiple independent shops or warehouses under one account. Each store has isolated stock, its own sales, and its own assigned Manager with a phone number and PIN. You can also transfer stock between warehouses.",
      },
      {
        question: "Which Mobile Money payment methods are supported?",
        answer:
          "Kuettu Global POS supports all major Mobile Money operators in DRC: M-Pesa (Vodacom), Airtel Money, Orange Money, and Afrimoney with instant phone confirmation. Collections in Congolese Francs (CDF) and US Dollars ($) are tracked separately from cash.",
      },
      {
        question: "What hardware (printers, barcode scanners) is compatible?",
        answer:
          "The app runs on any Android / iPhone smartphone, tablet, PC, or Mac. It is compatible with USB and Bluetooth barcode scanners, as well as 58mm and 80mm thermal receipt printers.",
      },
    ]
    : [
      {
        question: "Est-ce que l'application fonctionne vraiment sans connexion Internet ?",
        answer:
          "Oui, à 100% ! Kuettu Global POS est conçu avec une technologie hors-ligne avancée. Vous pouvez encaisser des ventes, enregistrer des nouveaux clients, ajouter des produits et tenir votre carnet de dettes toute la journée sans aucun réseau Internet ni électricité continue. Aucune coupure réseau ne bloque votre caisse.",
      },
      {
        question: "Que se passe-t-il lorsque la connexion Internet revient ?",
        answer:
          "Dès que votre téléphone, tablette ou ordinateur capte la 3G/4G ou le Wi-Fi, Kuettu Global POS synchronise automatiquement et de manière transparente toutes les transactions enregistrées vers nos serveurs Cloud sécurisés. Vos données sont sauvegardées et consultables à distance par le propriétaire sans intervention manuelle.",
      },
      {
        question: "Comment fonctionne la relance WhatsApp des clients endettés ?",
        answer:
          "En un seul clic sur le profil d'un client dans le Carnet de Dettes, Kuettu génère un message WhatsApp pré-rempli avec le nom du client, le montant exact dû en Francs Congolais ou Dollars, ainsi que la date de la dette. Vous pouvez choisir entre 3 modèles : Courtois, Rappel standard ou Urgent.",
      },
      {
        question: "Mes données sont-elles protégées en cas de vol ou de casse de mon appareil ?",
        answer:
          "Oui. Dès qu'une synchronisation Cloud a eu lieu, toutes vos données (produits, ventes, dettes, historique) sont chiffrées et sauvegardées sur nos serveurs. En cas de perte d'appareil, il vous suffit de vous reconnecter sur un autre téléphone ou ordinateur avec votre compte pour tout récupérer instantanément.",
      },
      {
        question: "Puis-je créer des accès pour mes caissiers sans qu'ils voient mes marges d'achat ?",
        answer:
          "Absolument. Vous pouvez créer autant de profils caissiers que nécessaire avec des codes PIN simplifiés à 4 chiffres. Les caissiers ont uniquement accès à l'écran de vente et d'encaissement, sans jamais pouvoir consulter vos prix d'achat, vos marges bénéficiaires ni vos rapports financiers de gérance.",
      },
      {
        question: "Comment fonctionne le mode Multi-Magasins (Plan Business) ?",
        answer:
          "Le forfait Business vous permet de créer et piloter plusieurs boutiques ou dépôts indépendants sous le même compte. Chaque magasin dispose de son stock isolé, de ses propres ventes et de son propre Gérant assigné avec son numéro de téléphone et code PIN. Vous pouvez également effectuer des transferts de stock entre vos dépôts.",
      },
      {
        question: "Quels moyens de paiement Mobile Money sont supportés ?",
        answer:
          "Kuettu Global POS prend en charge tous les opérateurs majeurs de Mobile Money en RDC : M-Pesa (Vodacom), Airtel Money, Orange Money et Afrimoney avec confirmation instantanée sur le téléphone. Les encaissements en Francs Congolais (CDF) et en Dollars ($) sont comptabilisés séparément des espèces.",
      },
      {
        question: "Quels matériels (imprimantes, lecteurs code-barre) sont compatibles ?",
        answer:
          "L'application fonctionne sur n'importe quel smartphone Android / iPhone, tablette, PC ou Mac. Elle est compatible avec les douchettes et lecteurs de code-barres USB/Bluetooth, ainsi que les imprimantes thermiques de reçus 58mm et 80mm.",
      },
    ];

  const businessTypes = isEn
    ? [
      {
        title: "Restaurants, Bars & Lounges",
        subtitle: "Proforma bills, table management (Hold) & split payments",
        desc: "Manage open orders by table, print proforma checks before settlement, and accept split payments (Cash + Mobile Money).",
        icon: "🍽️",
        badge: "New • Restaurant Pro",
        gradient: "from-amber-500/10 to-orange-500/10 border-amber-200/80",
      },
      {
        title: "Grocery Stores & Mini-Markets",
        subtitle: "Fast checkout, multi-item carts & instant change",
        desc: "Check out in under 3 seconds with product photos, dual-currency handling (CDF / USD), and strict cash drawer control.",
        icon: "🥫",
        badge: "Most Popular",
        gradient: "from-emerald-500/10 to-teal-500/10 border-emerald-200/80",
      },
      {
        title: "Hardware & Building Materials",
        subtitle: "Supplier debt ledger & contractor credit",
        desc: "Track deliveries of cement, rebar, and tools. Send credit summaries via WhatsApp to contractors in 1 click.",
        icon: "🔨",
        badge: "Credit Ready",
        gradient: "from-blue-500/10 to-indigo-500/10 border-blue-200/80",
      },
      {
        title: "Print Shops & Office Services",
        subtitle: "Service invoicing, quotes & copy billing",
        desc: "Generate professional invoices for prints, large-format jobs, typing, and office supplies with negotiated discounts.",
        icon: "🖨️",
        badge: "Services & Quotes",
        gradient: "from-indigo-500/10 to-purple-500/10 border-indigo-200/80",
      },
      {
        title: "Apparel & Fashion Boutiques",
        subtitle: "Visual catalog & size/color tracking",
        desc: "Visual touch POS with high-definition product photos of clothing and shoes for a modern, error-free customer experience.",
        icon: "👗",
        badge: "Visual & Photos",
        gradient: "from-purple-500/10 to-pink-500/10 border-purple-200/80",
      },
      {
        title: "Beverage Depots & Wholesalers",
        subtitle: "Inter-depot transfers & bulk volumes",
        desc: "Manage crates, cartons, and kegs with critical threshold alerts, Mobile Money collections, and multi-branch consolidation.",
        icon: "🍺",
        badge: "Multi-Depot",
        gradient: "from-sky-500/10 to-cyan-500/10 border-sky-200/80",
      },
    ]
    : [
      {
        title: "Restaurants, Bars & Terrasses",
        subtitle: "Additions proforma, gestion de tables (Hold) & multi-paiements",
        desc: "Gérez les commandes en attente par table, imprimez des additions proforma avant règlement et encaissez en plusieurs modes (Cash + Mobile Money).",
        icon: "🍽️",
        badge: "Nouveau • Spécial Resto",
        gradient: "from-amber-500/10 to-orange-500/10 border-amber-200/80",
      },
      {
        title: "Alimentations & Supérettes",
        subtitle: "Ventes rapides, articles multiples & monnaie instantanée",
        desc: "Encaissez en moins de 3 secondes avec photos d'articles, gestion des devises doubles (CDF / USD) et contrôle strict du tiroir-caisse.",
        icon: "🥫",
        badge: "Très Populaire",
        gradient: "from-emerald-500/10 to-teal-500/10 border-emerald-200/80",
      },
      {
        title: "Quincailleries & Matériaux",
        subtitle: "Carnet de dettes fournisseurs & crédit chantiers",
        desc: "Suivez les livraisons de ciment, fers à béton et outillage. Envoyez des récapitulatifs de créances par WhatsApp aux entrepreneurs en 1 clic.",
        icon: "🔨",
        badge: "Spécial Crédit",
        gradient: "from-blue-500/10 to-indigo-500/10 border-blue-200/80",
      },
      {
        title: "Services d'Impression & Bureautique",
        subtitle: "Facturation de prestations, devis & photocopies",
        desc: "Générez des factures professionnelles pour tirages, impressions grand format, saisie et fournitures de bureau avec remises négociées.",
        icon: "🖨️",
        badge: "Services & Devis",
        gradient: "from-indigo-500/10 to-purple-500/10 border-indigo-200/80",
      },
      {
        title: "Magasins Prêt-à-porter & Mode",
        subtitle: "Catalogue avec photos & suivi des tailles/couleurs",
        desc: "Caisse tactile visuelle avec photos haute définition des vêtements et chaussures pour une expérience client moderne et sans erreur.",
        icon: "👗",
        badge: "Visuel & Photos",
        gradient: "from-purple-500/10 to-pink-500/10 border-purple-200/80",
      },
      {
        title: "Dépôts de Boissons & Grossistes",
        subtitle: "Transferts entre dépôts & gros volumes",
        desc: "Gérez vos casiers, cartons et fûts avec alertes de seuil critique, encaissements Mobile Money et consolidation multi-points de vente.",
        icon: "🍺",
        badge: "Multi-Dépôts",
        gradient: "from-sky-500/10 to-cyan-500/10 border-sky-200/80",
      },
    ];

  return (
    <div
      ref={landingContainerRef}
      className="relative flex-1 bg-white text-slate-900 overflow-x-clip landing-sf-pro font-sans antialiased tracking-tight"
    >
      {/* ========================================================= */}
      {/* 1. HERO SECTION (ADAPTED CLAPOS DESIGN - BLUE THEME)      */}
      {/* ========================================================= */}
      <section
        id="hero"
        data-chapter="hero"
        className="relative z-10 overflow-hidden bg-white text-slate-900 pt-16 pb-24 px-4 sm:px-6 lg:px-8 border-b border-slate-100"
      >
        <HeroAmbient3D />
        {/* Ambient background glow in blue */}
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[850px] h-[450px] bg-blue-500/10 blur-[150px] rounded-full pointer-events-none" />

        <div className="max-w-7xl mx-auto relative z-10 text-center">
          {/* Top Pill Badge in blue */}
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-slate-50 border border-slate-200/80 text-xs font-semibold shadow-xs mb-6">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">{t("100% Hors-Ligne", "100% Offline")}</span>
            <span className="text-slate-600">{t("Caisse Tactile & Carnet de Dettes WhatsApp", "Touch POS & WhatsApp Debt Ledger")}</span>
          </div>

          {/* Main Hero Headline with blue accent */}
          <h1 className="text-4xl sm:text-6xl lg:text-[62px] font-extrabold tracking-tight text-slate-900 leading-[1.14] max-w-4xl mx-auto">
            {t(
              <>
                Pilotez votre Caisse, vos Stocks et vos{" "}
                <span className="text-blue-600">Créances Clients</span>{" "}
                même sans Internet.
              </>,
              <>
                Manage your POS, Inventory and{" "}
                <span className="text-blue-600">Customer Debts</span>{" "}
                even without Internet.
              </>
            )}
          </h1>

          {/* Subtitle with exact original text */}
          <p className="text-slate-500 text-sm sm:text-base lg:text-lg max-w-3xl mx-auto mt-6 leading-relaxed">
            {t(
              <>
                <b>Kuettu Global POS</b> est la solution tout-en-un conçue pour les commerces d'Afrique :
                caisse tactile <b>0ms sans latence</b>, carnet de dettes avec <b>relance WhatsApp en 1 clic</b>,
                supervision <b>multi-magasins</b> et encaissement direct <b>Mobile Money (Vodacom M-Pesa, Airtel Money, Orange Money, Afrimoney)</b>.
              </>,
              <>
                <b>Kuettu Global POS</b> is the all-in-one platform built for African businesses:
                <b>0ms zero-latency touch POS</b>, debt ledger with <b>1-click WhatsApp reminders</b>,
                <b>multi-store</b> supervision, and direct <b>Mobile Money payments (Vodacom M-Pesa, Airtel Money, Orange Money, Afrimoney)</b>.
              </>
            )}
          </p>

          {/* Centered CTAs with blue primary button */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-8">
            <Link
              href="/auth/register"
              className="w-full sm:w-auto py-3.5 px-8 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <span>{t("Créer mon Commerce Gratuitement", "Create My Store for Free")}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/pos"
              className="w-full sm:w-auto py-3.5 px-7 rounded-2xl bg-white hover:bg-slate-50 text-slate-800 font-bold text-sm border border-slate-200 shadow-xs flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              <PlayCircle className="w-4 h-4 text-blue-600" />
              <span>{t("Tester la Caisse Démo", "Try Demo POS")}</span>
            </Link>
          </div>

          {/* Centered Interactive POS Mockup with soft blue ambient glow */}
          <div className="mt-14 relative z-10">
            <div className="absolute inset-0 bg-blue-500/15 blur-3xl -z-10 transform scale-95 rounded-3xl" />
            <ScrollMediaFrame3D tiltDirection="center">
              <PosInteractiveMockup />
            </ScrollMediaFrame3D>
          </div>

          {/* 4 Key Metrics Bar with blue accents */}
          <div className="max-w-4xl mx-auto mt-14 pt-8 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
              <div className="text-blue-600 font-black text-xl font-mono">0ms</div>
              <div className="text-xs text-slate-800 font-semibold mt-0.5">{t("Mode Hors-Ligne", "Offline Mode")}</div>
              <div className="text-[10px] text-slate-400">{t("Zéro coupure", "Zero downtime")}</div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
              <div className="text-blue-600 font-black text-xl font-mono">{t("1 Clic", "1 Click")}</div>
              <div className="text-xs text-slate-800 font-semibold mt-0.5">WhatsApp</div>
              <div className="text-[10px] text-slate-400">{t("Relance dettes", "Debt reminders")}</div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
              <div className="text-blue-600 font-black text-xl font-mono">M-Pesa</div>
              <div className="text-xs text-slate-800 font-semibold mt-0.5">Mobile Money</div>
              <div className="text-[10px] text-slate-400">CDF & USD</div>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
              <div className="text-blue-600 font-black text-xl font-mono">Multi-Shop</div>
              <div className="text-xs text-slate-800 font-semibold mt-0.5">Supervision</div>
              <div className="text-[10px] text-slate-400">{t("Gérant à distance", "Remote management")}</div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 1.2 CONTAINED 3D DYNAMIC IMAGE SCROLL STAGE               */}
      {/* ========================================================= */}
      <section className="relative z-10 bg-white pt-10 pb-4">
        <Dynamic3DGallery scrollProgressRef={scrollProgressRef} />
      </section>

      {/* ========================================================= */}
      {/* 1.5 NOUVELLE SECTION VITRINE : PANIER POS & STOCK         */}
      {/* Inspirée fidèlement de la maquette Dribbble / 21st.dev    */}
      {/* ========================================================= */}
      <div data-chapter="showcase" className="relative z-10">
        <PosStockShowcase />
      </div>

      {/* ========================================================= */}
      {/* 1.8 NOUVEAU BANDEAU GUIDE PAS-À-PAS                       */}
      {/* ========================================================= */}
      <section className="py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <RevealOnScroll direction="up">
          <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl border border-blue-800/60 relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold border border-blue-400/30">
                <BookOpen className="w-3.5 h-3.5 text-blue-400" />
                <span>{t("Nouveau • Guide Complet de Prise en Main", "New • Complete Getting Started Guide")}</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-white">
                {t("Comprendre le parcours : De l'onboarding au paiement de votre forfait", "Understand the workflow: From onboarding to plan activation")}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {t(
                  "Apprenez en 7 étapes simples comment configurer vos devises, créer les codes PIN de vos caissiers, relancer vos dettes par WhatsApp et payer votre abonnement via Vodacom M-Pesa, Airtel Money, Orange Money ou Wave.",
                  "Learn in 7 simple steps how to configure currencies, create cashier PINs, send WhatsApp debt reminders, and pay your subscription via Vodacom M-Pesa, Airtel Money, Orange Money, or Wave."
                )}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto shrink-0">
              <Link
                href="/guide"
                className="w-full sm:w-auto py-3 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-lg shadow-emerald-950 flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <span>{t("Consulter le Guide Pas-à-Pas", "View Step-by-Step Guide")}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 2. SECTION 1 : OFFLINE & CLOUD (#features) */}
      {/* ========================================================= */}
      <section
        id="features"
        data-chapter="offline"
        className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-b border-slate-100 bg-white"
      >
        <RevealOnScroll direction="up">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column : 3D Framed Workflow Video + Dynamic Poster */}
            <div className="lg:col-span-6 order-2 lg:order-1">
              <ScrollMediaFrame3D tiltDirection="left">
                <OptimizedWorkflowVideo
                  src={WORKFLOW_VIDEOS.offlinePos.src}
                  webmSrc={WORKFLOW_VIDEOS.offlinePos.webmSrc}
                  poster={WORKFLOW_VIDEOS.offlinePos.poster}
                  alt={WORKFLOW_VIDEOS.offlinePos.alt}
                  className="h-[340px] sm:h-[400px]"
                >
                  <div className="absolute top-4 right-4 z-20 bg-emerald-600 text-white px-3 py-1 rounded-full text-xs font-black shadow-md flex items-center gap-1.5">
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>{t("0ms Latence Locale", "0ms Local Latency")}</span>
                  </div>
                  <div className="absolute bottom-4 left-4 z-20 bg-slate-900/90 backdrop-blur-sm text-white p-3 rounded-2xl text-xs max-w-xs border border-white/10">
                    <p className="font-bold text-emerald-400">{t("Déconnexion Internet ?", "Internet Disconnected?")}</p>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      {t(
                        "Aucun blocage. Le stock se décompte et les tickets s'impriment immédiatement.",
                        "Zero interruption. Stock updates and receipts print immediately."
                      )}
                    </p>
                  </div>
                </OptimizedWorkflowVideo>
              </ScrollMediaFrame3D>
            </div>

            {/* Right Column : Features */}
            <div className="lg:col-span-6 order-1 lg:order-2 space-y-4 text-left">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3.5 py-1 rounded-full border border-emerald-200">
                {t("Résilience & Continuité d'Activité", "Resilience & Business Continuity")}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 leading-tight">
                {t(
                  "Vendez sans aucune interruption, même sans Internet ni électricité continue",
                  "Sell without interruption, even without Internet or continuous power"
                )}
              </h2>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                {t(
                  <>
                    En Afrique, les pannes d'électricité et les coupures 3G/4G ne doivent plus jamais paralyser votre caisse.
                    <b> Kuettu Global POS</b> stocke 100% des articles, clients et ventes dans la mémoire locale sécurisée de votre appareil.
                  </>,
                  <>
                    In Africa, power outages and 3G/4G drops should never halt your checkout.
                    <b> Kuettu Global POS</b> stores 100% of your products, customers, and sales in your device's secure local memory.
                  </>
                )}
              </p>

              <div className="space-y-2.5 pt-2">
                <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-xs sm:text-sm text-slate-900">{t("Encaissement Tactile Ultra-Fluide", "Ultra-Smooth Touch Checkout")}</div>
                    <div className="text-xs text-slate-500">{t("Ajout d'articles au panier instantané, calcul automatique de la monnaie et rendu en CDF ou USD.", "Instant cart addition, automatic change calculation, and dual-currency rendering in CDF or USD.")}</div>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-xs sm:text-sm text-slate-900">{t("Sauvegarde Automatique Continue", "Continuous Automatic Backup")}</div>
                    <div className="text-xs text-slate-500">{t("Dès que le réseau revient, toutes les ventes sont sauvegardées automatiquement sur nos serveurs Cloud sécurisés.", "As soon as connectivity returns, all sales are automatically backed up to our secure Cloud servers.")}</div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Link
                  href="/pos"
                  className="inline-flex items-center gap-2 py-3 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow transition-all"
                >
                  <span>{t("Tester la caisse tactile", "Try the Touch POS")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 3. SECTION 2 : CARNET DE DETTES & WHATSAPP */}
      {/* ========================================================= */}
      <section
        data-chapter="debts"
        className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-b border-slate-100 bg-gradient-to-b from-rose-50/30 to-white"
      >
        <RevealOnScroll direction="up">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column : Features */}
            <div className="lg:col-span-6 space-y-4 text-left">
              <span className="text-xs font-black uppercase tracking-wider text-rose-700 bg-rose-50 px-3.5 py-1 rounded-full border border-rose-200">
                {t("Recouvrement Intelligent", "Smart Debt Recovery")}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 leading-tight">
                {t("Carnet de Dettes & Relances WhatsApp en 1 Clic", "Debt Ledger & 1-Click WhatsApp Reminders")}
              </h2>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                {t(
                  "Fini les cahiers de crédit tachés, raturés ou égarés qui vous font perdre de l'argent. Suivez l'historique complet de chaque débiteur et encaissez vos créances plus rapidement.",
                  "Say goodbye to stained, crossed-out, or lost credit notebooks that cost you money. Track every debtor's full history and collect payments faster."
                )}
              </p>

              <div className="space-y-3 pt-2">
                <div className="p-3.5 rounded-2xl bg-white border border-rose-100 shadow-sm flex items-start gap-3">
                  <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-xs sm:text-sm text-slate-900">{t("3 Modèles de Messages Personnalisés", "3 Custom Message Templates")}</div>
                    <div className="text-xs text-slate-500">{t("Courtois, Rappel d'échéance ou Recouvrement ferme pré-rempli avec le nom et le montant exact.", "Polite, Due-date reminder, or Firm collection pre-filled with the customer's name and exact balance.")}</div>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-rose-100 shadow-sm flex items-start gap-3">
                  <Receipt className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-xs sm:text-sm text-slate-900">{t("Reçus Numériques & Historique de Remboursement", "Digital Receipts & Repayment History")}</div>
                    <div className="text-xs text-slate-500">{t("Envoyez les reçus de paiement par WhatsApp pour rassurer vos clients et éviter toute contestation.", "Send payment receipts via WhatsApp to reassure customers and prevent any disputes.")}</div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Link
                  href="/debts"
                  className="inline-flex items-center gap-2 py-3 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-600/20 transition-all"
                >
                  <span>{t("Explorer le Carnet de Dettes", "Explore Debt Ledger")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Right Column : 3D Framed Workflow Video + Dynamic Poster */}
            <div className="lg:col-span-6">
              <ScrollMediaFrame3D tiltDirection="right">
                <OptimizedWorkflowVideo
                  src={WORKFLOW_VIDEOS.debtsWhatsapp.src}
                  webmSrc={WORKFLOW_VIDEOS.debtsWhatsapp.webmSrc}
                  poster={WORKFLOW_VIDEOS.debtsWhatsapp.poster}
                  alt={WORKFLOW_VIDEOS.debtsWhatsapp.alt}
                  className="h-[340px] sm:h-[400px]"
                >
                  <div className="absolute top-4 left-4 z-20 bg-emerald-500 text-white px-3 py-1 rounded-full text-xs font-black shadow-md flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{t("WhatsApp Connecté", "WhatsApp Connected")}</span>
                  </div>
                  <div className="absolute bottom-4 right-14 z-20 bg-slate-900/90 backdrop-blur-sm text-white p-3 rounded-2xl text-xs max-w-xs border border-white/10 text-left">
                    <p className="font-bold text-emerald-400">{t("Message Pré-rempli :", "Pre-filled Message:")}</p>
                    <p className="text-[10px] text-slate-300 mt-0.5">
                      {t(
                        '"Bonjour M. Kasongo, rappel de votre solde de 45 000 FC pour votre achat du 12/08..."',
                        '"Hello Mr. Kasongo, friendly reminder of your 45,000 FC balance for your purchase on 12/08..."'
                      )}
                    </p>
                  </div>
                </OptimizedWorkflowVideo>
              </ScrollMediaFrame3D>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 4. SECTION 3 : MULTI-BOUTIQUES & SUPERVISION */}
      {/* ========================================================= */}
      <section
        id="about"
        data-chapter="multistore"
        className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-b border-slate-100 bg-white"
      >
        <RevealOnScroll direction="up">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column : 3D Framed Workflow Video + Dynamic Poster */}
            <div className="lg:col-span-6 order-2 lg:order-1">
              <ScrollMediaFrame3D tiltDirection="left">
                <OptimizedWorkflowVideo
                  src={WORKFLOW_VIDEOS.multiStore.src}
                  webmSrc={WORKFLOW_VIDEOS.multiStore.webmSrc}
                  poster={WORKFLOW_VIDEOS.multiStore.poster}
                  alt={WORKFLOW_VIDEOS.multiStore.alt}
                  className="h-[340px] sm:h-[400px]"
                >
                  <div className="absolute top-4 right-4 z-20 bg-indigo-600 text-white px-3 py-1 rounded-full text-xs font-black shadow-md flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5" />
                    <span>{t("Multi-Boutiques & Dépôts", "Multi-Store & Warehouses")}</span>
                  </div>
                  <div className="absolute bottom-4 left-4 z-20 bg-slate-900/90 backdrop-blur-sm text-white p-3 rounded-2xl text-xs max-w-xs border border-white/10 text-left">
                    <p className="font-bold text-indigo-300">{t("Supervision en Temps Réel :", "Real-Time Supervision:")}</p>
                    <p className="text-[10px] text-slate-300 mt-0.5">
                      {t(
                        "Consolidation du chiffre d'affaires et contrôle des transferts de stock entre vos dépôts.",
                        "Consolidated revenue reporting and full control of stock transfers across your warehouses."
                      )}
                    </p>
                  </div>
                </OptimizedWorkflowVideo>
              </ScrollMediaFrame3D>
            </div>

            {/* Right Column : Features */}
            <div className="lg:col-span-6 order-1 lg:order-2 space-y-4 text-left">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3.5 py-1 rounded-full border border-indigo-200">
                {t("Plan Business Multi-Magasins", "Multi-Store Business Plan")}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 leading-tight">
                {t(
                  "Pilotez vos Boutiques & Dépôts à Distance sur Votre Smartphone",
                  "Manage Your Stores & Warehouses Remotely from Your Smartphone"
                )}
              </h2>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                {t(
                  "Vous possédez plusieurs points de vente ou des dépôts de distribution ? Créez jusqu'à 10 boutiques sous le même compte avec des stocks étanches et des gérants dédiés.",
                  "Running multiple retail locations or distribution depots? Create up to 10 stores under one account with isolated inventories and dedicated managers."
                )}
              </p>

              <div className="space-y-2.5 pt-2">
                <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                  <ArrowRightLeft className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-xs sm:text-sm text-slate-900">{t("Transferts de Stock Traçables", "Trackable Stock Transfers")}</div>
                    <div className="text-xs text-slate-500">{t("Déplacez des cartons ou marchandises d'un dépôt central vers vos magasins avec traçabilité complète.", "Move cartons or goods from a central warehouse to your retail shops with full audit trails.")}</div>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/70">
                  <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-xs sm:text-sm text-slate-900">{t("Protection Anti-Fraude & Marges Masquées", "Anti-Fraud Protection & Hidden Margins")}</div>
                    <div className="text-xs text-slate-500">{t("Les caissiers n'ont pas accès à vos bénéfices réels ni à vos prix d'achat fournisseurs.", "Cashiers never see your actual profit margins or supplier purchase costs.")}</div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Link
                  href="/owner"
                  className="inline-flex items-center gap-2 py-3 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/20 transition-all"
                >
                  <span>{t("Accéder à l'Espace Gérant", "Open Owner Portal")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 5. SECTION 4 : MOBILE MONEY (#mobile-money) */}
      {/* ========================================================= */}
      <section
        id="mobile-money"
        data-chapter="mobile-money"
        className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-b border-slate-100 bg-gradient-to-b from-sky-50/40 to-white"
      >
        <RevealOnScroll direction="up">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column : Features */}
            <div className="lg:col-span-6 space-y-4 text-left">
              <span className="text-xs font-black uppercase tracking-wider text-sky-700 bg-sky-50 px-3.5 py-1 rounded-full border border-sky-200">
                {t("Paiements Mobile Money Intégrés", "Built-in Mobile Money Payments")}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 leading-tight">
                {t("Paiements Mobile Money & Double Devise CDF / USD", "Mobile Money Payments & Dual Currency CDF / USD")}
              </h2>
              <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                {t(
                  "Acceptez les paiements par **Vodacom M-Pesa**, **Airtel Money**, **Orange Money** et **Afrimoney** en direct à la caisse et pour vos abonnements.",
                  "Accept payments via **Vodacom M-Pesa**, **Airtel Money**, **Orange Money**, and **Afrimoney** directly at the register and for your subscriptions."
                )}
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-3 bg-white rounded-2xl border border-sky-100 shadow-sm">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Coins className="w-4 h-4 text-amber-500" />
                    <span>{t("Francs & Dollars", "Francs & Dollars")}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {t(
                      "Gestion séparée des espèces en CDF et en Dollars avec taux paramétrable.",
                      "Separate cash tracking in CDF and US Dollars with customizable exchange rates."
                    )}
                  </p>
                </div>

                <div className="p-3 bg-white rounded-2xl border border-sky-100 shadow-sm">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-sky-600" />
                    <span>{t("Push USSD Mobile Direct", "Direct Mobile USSD Push")}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {t(
                      "Débit direct et confirmation instantanée sur le téléphone du client.",
                      "Direct charge and instant confirmation on the customer's phone."
                    )}
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <Link
                  href="/billing"
                  className="inline-flex items-center gap-2 py-3 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md shadow-sky-600/20 transition-all"
                >
                  <span>{t("Découvrir les forfaits Mobile Money", "Explore Mobile Money Plans")}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Right Column : 3D Framed Workflow Video + Dynamic Poster */}
            <div className="lg:col-span-6">
              <ScrollMediaFrame3D tiltDirection="right">
                <OptimizedWorkflowVideo
                  src={WORKFLOW_VIDEOS.mobileMoney.src}
                  webmSrc={WORKFLOW_VIDEOS.mobileMoney.webmSrc}
                  poster={WORKFLOW_VIDEOS.mobileMoney.poster}
                  alt={WORKFLOW_VIDEOS.mobileMoney.alt}
                  className="h-[340px] sm:h-[400px]"
                >
                  <div className="absolute top-4 left-4 z-20 bg-sky-600 text-white px-3 py-1 rounded-full text-xs font-black shadow-md flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>M-Pesa • Airtel • Orange</span>
                  </div>
                  <div className="absolute bottom-4 right-14 z-20 bg-slate-900/90 backdrop-blur-sm text-white p-3 rounded-2xl text-xs max-w-xs border border-white/10 text-left">
                    <p className="font-bold text-sky-300">{t("Rapprochement de Caisse :", "Cash Reconciliation:")}</p>
                    <p className="text-[10px] text-slate-300 mt-0.5">
                      {t(
                        "Clôture journalière (Ticket Z) séparant le cash du tiroir et les soldes Mobile Money.",
                        "Daily closing (Z-Report) separating drawer cash from Mobile Money balances."
                      )}
                    </p>
                  </div>
                </OptimizedWorkflowVideo>
              </ScrollMediaFrame3D>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 6. TYPES D'ENTREPRISES SECTION (#types) */}
      {/* ========================================================= */}
      <section id="types" data-chapter="types" className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-slate-50 border-y border-slate-200/80">
        <RevealOnScroll direction="up">
          <div className="max-w-7xl mx-auto">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 px-3.5 py-1 rounded-full border border-indigo-200">
                {t("Adapté à Votre Activité", "Tailored to Your Business")}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mt-3">
                {t("Une solution taillée sur mesure pour tous les secteurs de commerce", "A custom-built solution for every retail and trade sector")}
              </h2>
              <p className="text-slate-500 text-sm sm:text-base mt-2">
                {t(
                  "Que vous gériez une boutique de quartier, un dépôt de gros ou une quincaillerie, Kuettu s'adapte à votre mode de fonctionnement.",
                  "Whether you run a neighborhood shop, a wholesale depot, or a hardware store, Kuettu adapts to how you work."
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {businessTypes.map((b) => (
                <div
                  key={b.title}
                  className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between relative overflow-hidden"
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-3xl p-2.5 bg-slate-100 rounded-2xl">{b.icon}</span>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {b.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-extrabold text-slate-900 text-base mb-1">{b.title}</h3>
                    <div className="text-xs font-semibold text-indigo-600 mb-2.5">{b.subtitle}</div>
                    <p className="text-xs text-slate-600 leading-relaxed">{b.desc}</p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>{t("Prêt à l'emploi", "Ready to use")}</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 7. SECTION TARIFS & LES 4 PLANS OFFICIELS (#pricing) */}
      {/* ========================================================= */}
      <section id="pricing" data-chapter="pricing" className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto bg-white">
        <RevealOnScroll direction="up">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <span className="text-xs font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3.5 py-1 rounded-full border border-blue-200">
              {t("Forfaits & Tarifs Transparents", "Transparent Plans & Pricing")}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mt-3">
              {t("Des formules adaptées à chaque taille de commerce", "Plans built for every business size")}
            </h2>
            <p className="text-slate-500 text-sm sm:text-base mt-2">
              {t(
                "Payez simplement en Francs Congolais ou Dollars via Vodacom M-Pesa, Airtel Money, Orange Money ou Afrimoney.",
                "Pay easily in Congolese Francs or US Dollars via Vodacom M-Pesa, Airtel Money, Orange Money, or Afrimoney."
              )}
            </p>
          </div>

          {/* 4 Official Plans Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
            {/* Plan 1: FREE (Découverte) */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  {t("Pour démarrer", "Starter")}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-3">{t("Découverte", "Discovery")}</h3>
                <div className="mt-3 mb-5">
                  <span className="text-3xl font-black text-slate-900">0 FC</span>
                  <span className="text-xs text-slate-500 ml-1">{t("Essai 7 jours", "7-day trial")}</span>
                </div>
                <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                  {t("Idéal pour tester la caisse tactile locale gratuitement pendant 7 jours.", "Ideal for testing the local touch POS free for 7 days.")}
                </p>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("1 Caisse tactile locale", "1 Local Touch POS")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("100 ventes par mois", "100 sales per month")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("Carnet de dettes (max 10 clients)", "Debt ledger (up to 10 customers)")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("Fonctionne 100% hors-ligne", "Works 100% offline")}</span>
                  </li>
                </ul>
              </div>

              <Link
                href="/auth/register"
                className="mt-6 w-full py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs text-center transition-colors block"
              >
                {t("Commencer l'Essai 7 Jours", "Start 7-Day Trial")}
              </Link>
            </div>

            {/* Plan 2: BASIC (Commerçant Basic) */}
            <div className="bg-white rounded-3xl p-6 border border-emerald-300 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {t("Accessible & Efficace", "Accessible & Efficient")}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-3">{t("Commerçant Basic", "Merchant Basic")}</h3>
                <div className="mt-3 mb-5">
                  <span className="text-3xl font-black text-slate-900">15 000 FC</span>
                  <span className="text-xs text-slate-500 ml-1">{t("/ mois (~5,50 $)", "/ month (~$5.50)")}</span>
                </div>
                <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                  {t("Parfait pour les boutiques de quartier avec relances de dettes.", "Perfect for neighborhood shops with debt reminders.")}
                </p>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("1 000 ventes par mois", "1,000 sales per month")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("Jusqu'à 10 Caisses & Caissiers", "Up to 10 Registers & Cashiers")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("Carnet de dettes (100 clients)", "Debt ledger (100 customers)")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("Relances WhatsApp en 1 clic", "1-click WhatsApp reminders")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("Sauvegarde Cloud automatique", "Automatic Cloud backup")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{t("Clôture quotidienne (Ticket Z)", "Daily closing (Z-Report)")}</span>
                  </li>
                </ul>
              </div>

              <Link
                href="/auth/register"
                className="mt-6 w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs text-center shadow transition-colors block"
              >
                {t("Choisir le Forfait Basic", "Choose Basic Plan")}
              </Link>
            </div>

            {/* Plan 3: PRO (Commerçant Pro - Star) */}
            <div className="bg-gradient-to-b from-blue-900 via-slate-900 to-blue-950 text-white rounded-3xl p-6 border-2 border-blue-500 shadow-2xl flex flex-col justify-between relative overflow-hidden transform lg:-translate-y-2">
              <div className="absolute top-3.5 right-3.5 bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 text-[9px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full shadow">
                {t("Plus Populaire ⭐", "Most Popular ⭐")}
              </div>

              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
                  {t("Performance Maximale", "Maximum Performance")}
                </span>
                <h3 className="text-xl font-black text-white mt-3">{t("Commerçant Pro", "Merchant Pro")}</h3>
                <div className="mt-3 mb-5">
                  <span className="text-3xl font-black text-white">30 000 FC</span>
                  <span className="text-xs text-blue-300 ml-1">{t("/ mois (~11 $)", "/ month (~$11)")}</span>
                </div>
                <p className="text-xs text-slate-300 mb-5 leading-relaxed">
                  {t("Le choix N°1 pour éliminer les pertes, marges nettes et dettes illimitées.", "The #1 choice to eliminate losses, track net margins, and manage unlimited debts.")}
                </p>

                <ul className="space-y-2.5 text-xs text-slate-200">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><b>{t("Ventes & Caisses illimitées", "Unlimited Sales & Registers")}</b></span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><b>{t("Carnet de dettes illimité", "Unlimited Debt Ledger")}</b></span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t("Relances WhatsApp automatiques", "Automated WhatsApp reminders")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t("Calcul des marges & bénéfices net", "Net margin & profit analytics")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t("Supervision gérant à distance", "Remote manager supervision")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t("Sauvegarde Cloud continue", "Continuous Cloud backup")}</span>
                  </li>
                </ul>
              </div>

              <Link
                href="/auth/register"
                className="mt-6 w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs text-center shadow-lg shadow-blue-600/40 transition-all block"
              >
                {t("Essai Gratuit 7 Jours", "7-Day Free Trial")}
              </Link>
            </div>

            {/* Plan 4: BUSINESS (Multi-Magasins) */}
            <div className="bg-white rounded-3xl p-6 border border-indigo-300 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {t("Réseaux & Dépôts", "Networks & Depots")}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-3">{t("Business Multi-Magasins", "Business Multi-Store")}</h3>
                <div className="mt-3 mb-5">
                  <span className="text-3xl font-black text-slate-900">100 000 FC</span>
                  <span className="text-xs text-slate-500 ml-1">{t("/ mois (~35 $)", "/ month (~$35)")}</span>
                </div>
                <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                  {t("Multi-boutiques, transferts entre dépôts et gérants isolés.", "Multi-store, inter-warehouse transfers, and isolated managers.")}
                </p>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span><b>{t("Jusqu'à 10 Boutiques & Dépôts", "Up to 10 Stores & Warehouses")}</b></span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{t("Transferts de stock inter-magasins", "Inter-store stock transfers")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{t("Gérants de boutiques dédiés", "Dedicated store managers")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{t("Export comptable Excel (CSV) & PDF", "Excel (CSV) & PDF accounting export")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{t("Consolidation réseau en temps réel", "Real-time network consolidation")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{t("Support prioritaire VIP WhatsApp", "VIP WhatsApp priority support")}</span>
                  </li>
                </ul>
              </div>

              <Link
                href="/auth/register"
                className="mt-6 w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs text-center shadow transition-all block"
              >
                {t("Choisir le Plan Business", "Choose Business Plan")}
              </Link>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 8. MATÉRIEL COMPATIBLE (#hardware) */}
      {/* ========================================================= */}
      <section id="hardware" data-chapter="hardware" className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-slate-900 text-white border-t border-slate-800">
        <RevealOnScroll direction="up">
          <div className="max-w-7xl mx-auto">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-3.5 py-1 rounded-full border border-emerald-500/20">
                {t("Prêt Pour Votre Matériel", "Ready for Your Hardware")}
              </span>
              <h2 className="text-2xl sm:text-4xl font-black text-white mt-3">
                {t("100% Compatible avec vos Équipements de Caisse", "100% Compatible with Your POS Hardware")}
              </h2>
              <p className="text-slate-400 text-sm sm:text-base mt-2">
                {t("Pas besoin d'acheter de matériel propriétaire coûteux. Utilisez ce que vous possédez déjà.", "No need to buy expensive proprietary hardware. Use the devices you already own.")}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-slate-800/60 p-6 rounded-3xl border border-slate-700/60 text-left space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
                  <Smartphone className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-white text-base">{t("Smartphones & Tablettes", "Smartphones & Tablets")}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {t(
                    "Fonctionne sur Android, iPhone, iPad ou tablettes tactiles bon marché sans configuration complexe.",
                    "Runs on Android, iPhone, iPad, or budget touch tablets with zero complex setup."
                  )}
                </p>
              </div>

              <div className="bg-slate-800/60 p-6 rounded-3xl border border-slate-700/60 text-left space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                  <Printer className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-white text-base">{t("Imprimantes Thermiques", "Thermal Printers")}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {t(
                    "Impression directe de tickets de caisse 58mm et 80mm via Bluetooth, Wi-Fi ou câble USB.",
                    "Direct 58mm and 80mm receipt printing via Bluetooth, Wi-Fi, or USB cable."
                  )}
                </p>
              </div>

              <div className="bg-slate-800/60 p-6 rounded-3xl border border-slate-700/60 text-left space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-400 flex items-center justify-center">
                  <Barcode className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-white text-base">{t("Lecteurs Code-Barres", "Barcode Scanners")}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {t(
                    "Compatible avec les douchettes USB et scanners Bluetooth pour scanner vos articles en 1 seconde.",
                    "Compatible with USB and Bluetooth barcode scanners to ring up items in 1 second."
                  )}
                </p>
              </div>

              <div className="bg-slate-800/60 p-6 rounded-3xl border border-slate-700/60 text-left space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
                  <Laptop className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-white text-base">{t("PC & Ordinateurs Portables", "PCs & Laptops")}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {t(
                    "Utilisable sur navigateur Chrome/Edge sous Windows, macOS ou Linux avec raccourcis clavier caisse.",
                    "Works on Chrome/Edge across Windows, macOS, or Linux with full POS keyboard shortcuts."
                  )}
                </p>
              </div>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 9. FAQ ACCORDION SECTION (#faq) */}
      {/* ========================================================= */}
      <section id="faq" data-chapter="faq" className="relative z-10 py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto bg-white">
        <RevealOnScroll direction="up">
          <div className="text-center mb-12">
            <span className="text-xs font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3.5 py-1 rounded-full border border-blue-200">
              {t("Foire Aux Questions", "Frequently Asked Questions")}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black text-slate-900 mt-3">
              {t("Questions Fréquentes sur Kuettu Global POS", "Frequently Asked Questions about Kuettu Global POS")}
            </h2>
            <p className="text-slate-500 text-sm sm:text-base mt-2">
              {t("Tout ce que vous devez savoir pour démarrer sereinement votre commerce.", "Everything you need to know to launch your business smoothly.")}
            </p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div
                  key={index}
                  className="border border-slate-200 rounded-2xl overflow-hidden transition-all bg-white shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(index)}
                    className="w-full p-4 sm:p-5 text-left font-bold text-sm sm:text-base text-slate-900 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-400 shrink-0 transition-transform duration-300 ${isOpen ? "rotate-180 text-blue-600" : ""
                        }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-5 sm:px-5 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 10. BOTTOM FINAL CTA BANNER */}
      {/* ========================================================= */}
      <section data-chapter="cta" className="relative z-10 py-16 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-white text-center">
        <RevealOnScroll direction="up">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/20 text-blue-300 text-xs font-bold border border-blue-400/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t("Essai Gratuit 7 Jours Sans Engagement", "7-Day Free Trial, No Commitment")}</span>
            </div>

            <h2 className="text-2xl sm:text-4xl font-black max-w-2xl mx-auto leading-tight">
              {t("Transformez la Gestion de Votre Commerce Dès Aujourd'hui", "Transform Your Business Management Today")}
            </h2>

            <p className="text-slate-300 text-xs sm:text-sm max-w-xl mx-auto leading-relaxed">
              {t(
                "Rejoignez les commerçants, supermarchés, quincailleries et dépôts d'Afrique qui éliminent les pertes de caisse et récupèrent leurs dettes avec Kuettu Global POS.",
                "Join merchants, supermarkets, hardware stores, and depots across Africa eliminating cash losses and recovering debts with Kuettu Global POS."
              )}
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/auth/register"
                className="w-full sm:w-auto py-3.5 px-8 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm shadow-xl shadow-blue-600/30 transition-all touch-press flex items-center justify-center gap-2"
              >
                <span>{t("Créer ma Boutique en 30s", "Create My Store in 30s")}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/auth/login"
                className="w-full sm:w-auto py-3.5 px-6 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-bold text-sm border border-white/20 transition-all touch-press"
              >
                <span>{t("Se Connecter au Terminal", "Sign In to Terminal")}</span>
              </Link>
            </div>
          </div>
        </RevealOnScroll>
      </section>

      {/* ========================================================= */}
      {/* 11. MODERN LANDING FOOTER (POWERED BY KUETTU CORPORATION) */}
      {/* ========================================================= */}
      <LandingFooter />
    </div>
  );
}
