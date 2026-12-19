"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth/auth-context";
import { useSidebar } from "./sidebar-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { useRouter } from "next/navigation";
import { useSync } from "@/lib/sync/sync-context";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db/dexie-db";
import { PLAN_CONFIGS } from "@/lib/shared/types";
import { getPlanPriceInfo, getTenantTrialInfo } from "@/lib/constants/plans";
import {
  ShoppingCart,
  BookOpen,
  Package,
  BarChart3,
  Settings,
  Store as StoreIcon,
  Crown,
  Zap,
  Gift,
  ChevronLeft,
  ChevronRight,
  Receipt,
  FileSpreadsheet,
  Building,
  User,
  X,
  Sparkles,
  Wallet,
  Power,
  ShieldCheck,
  KeyRound,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Lock,
  LogOut,
  RefreshCw,
} from "lucide-react";
import CashReconciliationModal from "@/components/pos/cash-reconciliation-modal";
import ExportReportModal from "@/components/reports/export-report-modal";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    tenant,
    store,
    stores,
    isAuthenticated,
    isOwner,
    isManager,
    isCashier,
    isWaiter,
    isSimulating,
    plan,
    canAccess,
    selectStore,
    logout,
    lockTerminal,
    restoreOwnerRole,
    terminalUsers,
  } = useAuth();
  const { isCollapsed, toggleCollapse, isMobileOpen, setIsMobileOpen } = useSidebar();
  const { t } = useLanguage();
  const { rawCurrency, syncNow, isSyncing, pendingCount } = useSync();
  const [sidebarSyncToast, setSidebarSyncToast] = useState<string | null>(null);

  const handleSidebarSync = async () => {
    const res = await syncNow();
    setSidebarSyncToast(res.message);
    setTimeout(() => setSidebarSyncToast(null), 3500);
  };

  const handleSidebarLock = () => {
    setIsMobileOpen(false);
    lockTerminal();
    router.push("/auth/login");
  };

  const handleSidebarLogout = () => {
    if (confirm(t("Voulez-vous vraiment vous déconnecter de votre session ?", "Are you sure you want to sign out of your session?"))) {
      setIsMobileOpen(false);
      logout();
      router.push("/auth/login");
    }
  };

  // Count sales made this month for quota check
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const monthlySalesCount =
    useLiveQuery(
      async () => {
        try {
          if (typeof window === "undefined" || !tenant?.id) return 0;
          return await db.sales
            .filter((s) => (s.tenantId === tenant.id || !s.tenantId) && s.createdAt >= startOfMonth)
            .count();
        } catch {
          return 0;
        }
      },
      [tenant?.id, startOfMonth]
    ) || 0;

  const currentPlanConfig = PLAN_CONFIGS[plan] || PLAN_CONFIGS.FREE;
  const maxSales = currentPlanConfig.maxSalesPerMonth;
  const percentUsed = maxSales ? Math.min(Math.round((monthlySalesCount / maxSales) * 100), 100) : 0;
  const nextPlan = plan === "FREE" ? "BASIC" : plan === "BASIC" ? "PRO" : plan === "PRO" ? "BUSINESS" : null;
  const nextPriceInfo = nextPlan ? getPlanPriceInfo(nextPlan, rawCurrency) : null;
  const trialInfo = getTenantTrialInfo(tenant);

  // Reactively resolve business activity type across browsers, stores, and tenants
  const liveBusinessType =
    useLiveQuery(async () => {
      try {
        if (typeof window === "undefined") return null;
        if (store?.businessType) return store.businessType;
        if (tenant?.businessType) return tenant.businessType;
        if (store?.id) {
          const s = await db.stores.get(store.id);
          if (s?.businessType) return s.businessType;
        }
        if (tenant?.id) {
          const t = await db.tenants.get(tenant.id);
          if (t?.businessType) return t.businessType;
        }
        const firstStore = await db.stores.toCollection().first();
        if (firstStore?.businessType) return firstStore.businessType;
        const firstTenant = await db.tenants.toCollection().first();
        if (firstTenant?.businessType) return firstTenant.businessType;
        const storedBt = localStorage.getItem("pos_store_business_type");
        if (storedBt) return storedBt;
        return null;
      } catch {
        return null;
      }
    }, [store?.id, store?.businessType, tenant?.id, tenant?.businessType]);

  const displayBusinessType =
    liveBusinessType ||
    store?.businessType ||
    tenant?.businessType ||
    (typeof window !== "undefined" ? localStorage.getItem("pos_store_business_type") : null) ||
    "Commerce Général & Détail";

  // Modals state
  const [isCashClosingOpen, setIsCashClosingOpen] = useState(false);
  const [isExportReportOpen, setIsExportReportOpen] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  const handleRestoreOwnerClick = async () => {
    setIsRestoring(true);
    const res = await restoreOwnerRole();
    setIsRestoring(false);

    if (res.success) {
      setIsMobileOpen(false);
      router.push("/owner");
    } else {
      setPinInput("");
      setPinError(null);
      setIsPinModalOpen(true);
    }
  };

  const handleVerifyPinAndRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.length < 4) {
      setPinError(t("Code PIN à 4 chiffres requis.", "4-digit PIN code required."));
      return;
    }

    setIsRestoring(true);
    const res = await restoreOwnerRole(pinInput);
    setIsRestoring(false);

    if (res.success) {
      setIsPinModalOpen(false);
      setIsMobileOpen(false);
      router.push("/owner");
    } else {
      setPinError(res.message || t("Code PIN incorrect.", "Incorrect PIN code."));
      setPinInput("");
    }
  };

  // If not authenticated, on landing page (/), or on admin/auth pages, do not show the dashboard sidebar
  if (!isAuthenticated || pathname === "/" || pathname?.startsWith("/admin") || pathname?.startsWith("/auth")) {
    return null;
  }

  const navItems = [
    {
      label: t("Caisse & Vente", "POS & Sales"),
      shortLabel: t("Caisse", "POS"),
      href: "/pos",
      icon: ShoppingCart,
      color: "text-blue-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: true,
    },
    {
      label: t("Journal des Ventes", "Sales History"),
      shortLabel: t("Ventes", "Sales"),
      href: "/sales",
      icon: Receipt,
      color: "text-blue-500",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter,
    },
    {
      label: t("Carnet de Dettes", "Debt Ledger"),
      shortLabel: t("Dettes", "Debts"),
      href: "/debts",
      icon: BookOpen,
      color: "text-rose-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter,
    },
    {
      label: t("Clients & Fidélité", "Customers & Loyalty"),
      shortLabel: t("Clients", "Customers"),
      href: "/customers",
      icon: User,
      color: "text-sky-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter,
    },
    {
      label: t("Dépenses & Frais", "Expenses & Costs"),
      shortLabel: t("Dépenses", "Expenses"),
      href: "/expenses",
      icon: Wallet,
      color: "text-red-500",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter && (isOwner || isManager),
    },
    {
      label: t("Stocks & Articles", "Inventory & Items"),
      shortLabel: t("Stocks", "Stock"),
      href: "/inventory",
      icon: Package,
      color: "text-indigo-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter && (isOwner || isManager),
    },
    {
      label: t("Bilan & Marges", "Analytics & Margins"),
      shortLabel: t("Bilan", "Reports"),
      href: "/dashboard",
      icon: BarChart3,
      color: "text-emerald-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter && (isOwner || isManager),
    },
    {
      label: t("Espace Gérant", "Owner Portal"),
      shortLabel: t("Gérant", "Owner"),
      href: "/owner",
      icon: Crown,
      color: "text-amber-500",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter && isOwner,
    },
    {
      label: t("Forfaits & SaaS", "Plans & Billing"),
      shortLabel: t("Forfaits", "Billing"),
      href: "/billing",
      icon: Zap,
      color: "text-purple-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter && isOwner,
    },
    {
      label: t("Affiliation & Cadeaux", "Affiliate & Rewards"),
      shortLabel: t("Affiliation", "Affiliate"),
      href: "/affiliate",
      icon: Gift,
      color: "text-pink-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter && (isOwner || isManager),
    },
    {
      label: t("Paramètres", "Settings"),
      shortLabel: t("Réglages", "Settings"),
      href: "/settings",
      icon: Settings,
      color: "text-slate-600",
      bgActive: "bg-blue-600 text-white shadow-sm shadow-blue-500/25",
      allowed: !isWaiter && (isOwner || isManager),
    },
  ].filter((item) => item.allowed);

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between bg-white border-r border-slate-100/90 shadow-xs select-none">
      {/* 1. Header: Platform Brand */}
      <div className="p-4 border-b border-slate-100/70">
        <div className="flex items-center justify-between">
          <Link
            href="/pos"
            className={`flex items-center overflow-hidden transition-all ${
              isCollapsed ? "justify-center w-full" : "gap-2"
            }`}
            title="Kuettu Global POS"
          >
            <img
              src="/images/logo.png"
              alt="Kuettu Global POS"
              className={isCollapsed ? "h-6 w-auto object-contain" : "h-7 sm:h-8 w-auto object-contain"}
            />
          </Link>

          {/* Close button for Mobile Drawer */}
          <button
            onClick={() => setIsMobileOpen(false)}
            className="md:hidden p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-Store Switcher (Business Plan) */}
        {!isCollapsed && plan === "BUSINESS" && stores.length > 1 && (
          <div className="mt-3 pt-2.5 border-t border-slate-100">
            <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
              {t("Commerce Actif", "Active Store")}
            </label>
            <select
              value={store?.id || ""}
              onChange={(e) => selectStore(e.target.value)}
              className="w-full p-2 bg-slate-50 hover:bg-slate-100 text-slate-900 rounded-xl text-xs font-semibold border border-slate-200 outline-none cursor-pointer truncate transition-colors"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  🏬 {s.name} {s.managerName ? `(${s.managerName})` : ""}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 2. Navigation Menu Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1 no-scrollbar">
        {!isCollapsed && (
          <div className="space-y-2 mb-2">
            <div className="px-3 py-2 bg-gradient-to-r from-blue-50/80 to-indigo-50/70 border border-blue-100/90 rounded-2xl flex items-center gap-2.5 shadow-2xs">
              <div className="w-6 h-6 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Briefcase className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[9px] font-extrabold uppercase text-blue-600 tracking-wider">{t("Activité", "Business Type")}</div>
                <div className="text-xs font-bold text-slate-800 truncate" title={displayBusinessType}>
                  {displayBusinessType}
                </div>
              </div>
            </div>

            <div className="px-3 pt-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              {t("Menu Principal", "Main Menu")}
            </div>
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || (item.href === "/pos" && pathname === "/");

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setIsMobileOpen(false)}
              className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all relative touch-press ${
                isActive
                  ? item.bgActive
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
              } ${isCollapsed ? "justify-center px-2" : ""}`}
              title={item.label}
            >
              <Icon
                className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-105 ${
                  isActive ? "text-white" : "text-slate-500 group-hover:text-slate-800"
                }`}
              />

              {!isCollapsed ? (
                <span className="truncate">{item.label}</span>
              ) : (
                /* Tooltip for collapsed state */
                <span className="absolute left-full ml-2.5 px-2.5 py-1 bg-slate-900 text-white text-xs font-bold rounded-xl whitespace-nowrap shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                  {item.label}
                </span>
              )}
            </Link>
          );
        })}

        {/* Quick Modals Shortcuts (Ticket Z & Export) */}
        {!isCollapsed && !isWaiter && (
          <div className="pt-4 mt-3 border-t border-slate-100 space-y-1.5">
            <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              {t("Raccourcis Directs", "Quick Shortcuts")}
            </div>

            {canAccess("canPerformCashClosing") && (
              <button
                onClick={() => {
                  setIsCashClosingOpen(true);
                  setIsMobileOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 transition-colors touch-press text-left"
              >
                <Receipt className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{t("Ticket Z (Clôture)", "Z-Report (Closing)")}</span>
              </button>
            )}

            {canAccess("canExportReports") && (
              <button
                onClick={() => {
                  setIsExportReportOpen(true);
                  setIsMobileOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/60 transition-colors touch-press text-left"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>{t("Export Excel / CSV", "Export Excel / CSV")}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2B. RESTORE OWNER PROMPT WHEN SIMULATING */}
      {isSimulating && (
        <div className="p-2 border-t border-slate-100 bg-amber-50/40">
          {!isCollapsed ? (
            <button
              onClick={handleRestoreOwnerClick}
              disabled={isRestoring}
              className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs shadow-sm shadow-amber-500/20 transition-all touch-press"
              title="Restaurer l'accès propriétaire et gérant"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <Crown className="w-4 h-4 text-amber-100 shrink-0 animate-bounce" />
                <span className="truncate">{t("Restaurer Propriétaire", "Restore Owner")}</span>
              </div>
              <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
            </button>
          ) : (
            <button
              onClick={handleRestoreOwnerClick}
              disabled={isRestoring}
              className="w-full flex items-center justify-center p-2 rounded-xl bg-amber-500 text-white hover:bg-amber-600 shadow-sm transition-all"
              title={t("Restaurer l'accès Propriétaire", "Restore Owner Access")}
            >
              <Crown className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* 2C. PLAN & QUOTA STATUS WIDGET (Directly under menus, above user profile) */}
      {!isCollapsed && !isWaiter ? (
        <div className="p-3 border-t border-slate-100 bg-slate-50/60">
          <div className="p-3 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white shadow-md border border-slate-800 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-black text-white truncate leading-tight">
                    {plan === "FREE"
                      ? trialInfo.isTrialExpired
                        ? t("Essai 7j Expiré", "7d Trial Expired")
                        : `${t("Essai", "Trial")} (${trialInfo.daysRemaining}${t("j", "d")})`
                      : `${t("Forfait", "Plan")} ${currentPlanConfig.name}`}
                  </span>
                  <span className={`block text-[9px] font-medium ${plan === "FREE" && trialInfo.isTrialExpired ? "text-rose-400 font-black" : "text-slate-400"}`}>
                    {plan === "FREE" && trialInfo.isTrialExpired
                      ? t("Paiement Requis", "Payment Required")
                      : maxSales
                      ? `${monthlySalesCount} / ${maxSales} ${t("ventes", "sales")}`
                      : t("Ventes illimitées", "Unlimited sales")}
                  </span>
                </div>
              </div>

              <Link
                href="/billing"
                onClick={() => setIsMobileOpen(false)}
                className="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold shrink-0 transition-colors flex items-center gap-0.5"
              >
                <span>{t("Gérer", "Manage")}</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </Link>
            </div>

            {maxSales ? (
              <div className="space-y-1">
                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      percentUsed > 80 ? "bg-amber-500" : "bg-gradient-to-r from-blue-500 to-emerald-400"
                    }`}
                    style={{ width: `${percentUsed}%` }}
                  />
                </div>
              </div>
            ) : null}

            {nextPlan && (
              <div className="text-[10px] text-slate-300 flex items-center gap-1 leading-tight pt-1 border-t border-slate-800/80">
                <Zap className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="truncate">
                  {nextPlan === "BASIC" && t("Basic : 1 000 ventes & 10 caissiers", "Basic: 1,000 sales & 10 cashiers")}
                  {nextPlan === "PRO" && t("Pro : Ventes illimitées & WhatsApp", "Pro: Unlimited sales & WhatsApp")}
                  {nextPlan === "BUSINESS" && t("Business : Multi-Dépôts", "Business: Multi-Store")}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : isCollapsed && !isWaiter ? (
        <div className="p-2 border-t border-slate-100 flex justify-center">
          <Link
            href="/billing"
            className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center hover:bg-slate-800 shadow-sm transition-all group relative"
            title={`Forfait ${currentPlanConfig.name}`}
          >
            <Sparkles className="w-4 h-4" />
            <span className="absolute left-full ml-2.5 px-2.5 py-1 bg-slate-900 text-white text-xs font-bold rounded-xl whitespace-nowrap shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
              Forfait {currentPlanConfig.name}
            </span>
          </Link>
        </div>
      ) : null}

      {/* Quick Session Actions Bar (Synchro, Verrouiller, Déconnecter) */}
      <div className="p-3 border-t border-slate-100 bg-slate-50/70 space-y-2">
        {!isCollapsed ? (
          <>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-1 flex items-center justify-between">
              <span>{t("Session & Caisse", "Session & POS")}</span>
              {pendingCount > 0 && (
                <span className="text-[9px] font-bold text-amber-600 bg-amber-100 px-1.5 py-0.2 rounded-full">
                  {pendingCount} {t("en attente", "pending")}
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={handleSidebarSync}
                disabled={isSyncing}
                className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200/80 hover:bg-blue-50 hover:border-blue-200 text-slate-700 hover:text-blue-600 transition-all shadow-2xs group relative touch-press"
                title={t("Synchroniser avec le serveur", "Sync with server")}
              >
                <RefreshCw className={`w-4 h-4 text-blue-500 mb-1 ${isSyncing ? "animate-spin" : "group-hover:rotate-180 transition-transform duration-500"}`} />
                <span className="text-[10px] font-bold leading-tight">{t("Synchro", "Sync")}</span>
                {pendingCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full border-2 border-white" />
                )}
              </button>

              <button
                type="button"
                onClick={handleSidebarLock}
                className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200/80 hover:bg-amber-50 hover:border-amber-200 text-slate-700 hover:text-amber-600 transition-all shadow-2xs group touch-press"
                title={t("Verrouiller la caisse (Écran code PIN)", "Lock register (PIN screen)")}
              >
                <Lock className="w-4 h-4 text-amber-500 mb-1" />
                <span className="text-[10px] font-bold leading-tight">{t("Verrou", "Lock")}</span>
              </button>

              <button
                type="button"
                onClick={handleSidebarLogout}
                className="flex flex-col items-center justify-center p-2 rounded-xl bg-white border border-slate-200/80 hover:bg-rose-50 hover:border-rose-200 text-slate-700 hover:text-rose-600 transition-all shadow-2xs group touch-press"
                title={t("Déconnexion", "Sign Out")}
              >
                <LogOut className="w-4 h-4 text-rose-500 mb-1" />
                <span className="text-[10px] font-bold leading-tight">{t("Quitter", "Exit")}</span>
              </button>
            </div>
            {sidebarSyncToast && (
              <div className="text-[10px] font-semibold text-center text-blue-700 bg-blue-50 py-1 px-2 rounded-lg border border-blue-100 animate-in fade-in">
                {sidebarSyncToast}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={handleSidebarSync}
              disabled={isSyncing}
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-blue-50 text-blue-600 flex items-center justify-center transition-colors relative touch-press"
              title="Synchroniser"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full" />
              )}
            </button>
            <button
              type="button"
              onClick={handleSidebarLock}
              className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-amber-50 text-amber-600 flex items-center justify-center transition-colors touch-press"
              title="Verrouiller la caisse"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* 3. Footer with Soft User Pill Card & Power Button (as in screenshot) */}
      <div className="p-3 border-t border-slate-100/80 bg-white">
        {!isCollapsed ? (
          <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-sky-50/70 border border-sky-100/80 transition-all">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Circular Avatar */}
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-500 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                {user?.name?.slice(0, 1).toUpperCase() || "U"}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate leading-tight">
                  {user?.name || t("Utilisateur", "User")}
                </div>
                <div className="text-[10px] text-slate-400 font-medium truncate mt-0.5">
                  {isOwner
                    ? t("Gérant Propriétaire", "Store Owner")
                    : isWaiter
                    ? t("Serveur(se)", "Waiter")
                    : isCashier
                    ? t("Caissier", "Cashier")
                    : "Manager"}
                </div>
              </div>
            </div>

            {/* Logout / Power Button */}
            <button
              onClick={() => {
                if (confirm(t("Voulez-vous vous déconnecter de la caisse ?", "Sign out of the POS?"))) {
                  logout();
                }
              }}
              className="p-1.5 rounded-xl text-blue-500 hover:text-rose-600 hover:bg-white transition-colors shrink-0"
              title={t("Déconnexion", "Sign Out")}
            >
              <Power className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={toggleCollapse}
            className="w-full flex items-center justify-center p-2 rounded-xl text-blue-600 hover:bg-slate-100 transition-colors"
            title={t("Déplier le menu", "Expand menu")}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}

        {/* Legal links on Sidebar */}
        {!isCollapsed && (
          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-center gap-2 text-[10px] text-slate-400">
            <Link
              href="/terms"
              onClick={() => setIsMobileOpen(false)}
              className="hover:text-blue-600 transition-colors"
            >
              {t("Conditions (CGU)", "Terms")}
            </Link>
            <span>•</span>
            <Link
              href="/privacy"
              onClick={() => setIsMobileOpen(false)}
              className="hover:text-blue-600 transition-colors"
            >
              {t("Confidentialité", "Privacy")}
            </Link>
          </div>
        )}

        {/* Desktop Collapse Toggle */}
        {!isCollapsed && (
          <button
            onClick={toggleCollapse}
            className="hidden md:flex w-full items-center justify-center gap-1.5 mt-2 py-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-700 transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>{t("Replier", "Collapse")}</span>
          </button>
        )}
      </div>

      {/* Modal Dialogs */}
      <CashReconciliationModal
        isOpen={isCashClosingOpen}
        onClose={() => setIsCashClosingOpen(false)}
      />

      <ExportReportModal
        isOpen={isExportReportOpen}
        onClose={() => setIsExportReportOpen(false)}
      />

      {/* PIN Verification Modal for Owner Restoration */}
      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in zoom-in-95 duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
                  <Crown className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">{t("Restaurer Accès Propriétaire", "Restore Owner Access")}</h3>
                  <p className="text-[11px] text-slate-400">{t("Accès total au tableau de bord", "Full dashboard access")}</p>
                </div>
              </div>
              <button
                onClick={() => setIsPinModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-300">
              {t(
                "Veuillez saisir votre code PIN Propriétaire / Gérant pour réactiver immédiatement vos privilèges administrateur.",
                "Please enter your Owner / Manager PIN to immediately restore your administrator privileges."
              )}
            </div>

            {pinError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <form onSubmit={handleVerifyPinAndRestore} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                  {t("Code PIN Propriétaire (4 chiffres)", "Owner PIN Code (4 digits)")}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  autoFocus
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                  className="w-full text-center tracking-[0.6em] text-2xl font-mono py-3 rounded-2xl bg-slate-950 border border-slate-700 text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPinModalOpen(false)}
                  className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs"
                >
                  {t("Annuler", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={pinInput.length < 4 || isRestoring}
                  className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-amber-600/30"
                >
                  {isRestoring ? t("Vérification...", "Verifying...") : t("Déverrouiller", "Unlock")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* 1. Desktop Persistent Collapsible Sidebar */}
      <aside
        className={`hidden md:block sticky top-0 h-screen shrink-0 transition-all duration-300 ease-in-out z-30 ${
          isCollapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* 2. Mobile Drawer (Overlay) */}
      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
            onClick={() => setIsMobileOpen(false)}
          />

          {/* Drawer Panel */}
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl animate-in slide-in-from-left duration-200 z-10">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}

export default Sidebar;
