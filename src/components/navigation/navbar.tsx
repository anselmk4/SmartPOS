"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSync, COUNTRIES } from "@/lib/sync/sync-context";
import { useAuth } from "@/lib/auth/auth-context";
import { getTenantTrialInfo } from "@/lib/constants/plans";
import { useSidebar } from "./sidebar-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { LanguageToggle } from "@/components/shared/language-toggle";
import CashReconciliationModal from "@/components/pos/cash-reconciliation-modal";
import ExportReportModal from "@/components/reports/export-report-modal";
import {
  Store as StoreIcon,
  RefreshCw,
  Lock,
  LogOut,
  Menu,
  Receipt,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ChevronDown,
  Layers,
  HelpCircle,
  Info,
  DollarSign,
  PanelLeft,
  Crown,
} from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { isOnline, isSyncing, pendingCount, syncNow } = useSync();
  const {
    user,
    tenant,
    store,
    stores,
    isAuthenticated,
    isOwner,
    isCashier,
    isWaiter,
    isSimulating,
    restoreOwnerRole,
    plan,
    canAccess,
    selectStore,
    lockTerminal,
    logout,
  } = useAuth();
  const { toggleCollapse, toggleMobileOpen, isCollapsed } = useSidebar();
  const { t } = useLanguage();
  const [syncToast, setSyncToast] = useState<{ message: string; success: boolean } | null>(null);

  const activeCountry = COUNTRIES.find((c) => c.code === (store?.countryCode || tenant?.countryCode || "CD"));

  // Modals state
  const [isCashClosingOpen, setIsCashClosingOpen] = useState(false);
  const [isExportReportOpen, setIsExportReportOpen] = useState(false);

  // Public visitor menu items
  const publicNavItems = [
    { label: t("Fonctionnalités", "Features"), href: "/#features" },
    { label: t("Guide & Tuto", "Guide & Tutorial"), href: "/guide" },
    { label: t("Types d'entreprises", "Industries"), href: "/#types" },
    { label: t("Tarifs", "Pricing"), href: "/#pricing" },
    { label: t("À propos", "About"), href: "/#about" },
    { label: "FAQ", href: "/#faq" },
  ];

  const handleSyncClick = async () => {
    const res = await syncNow();
    setSyncToast({ message: res.message, success: res.success });
    setTimeout(() => setSyncToast(null), 4500);
  };

  const handleLockClick = () => {
    lockTerminal();
    router.push("/auth/login");
  };

  const handleLogoutClick = () => {
    if (confirm(t("Voulez-vous vraiment vous déconnecter de votre session ?", "Are you sure you want to sign out of your session?"))) {
      logout();
      router.push("/auth/login");
    }
  };

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const isLandingPage = pathname === "/" || pathname === "";
  const isAuthPage = pathname?.startsWith("/auth");
  const isDashboardView = isAuthenticated && !isLandingPage && !isAuthPage;

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs px-3 sm:px-5 py-2.5 shrink-0">
        <div className="w-full mx-auto flex items-center justify-between gap-3">
          {/* ========================================================= */}
          {/* LEFT SECTION */}
          {/* ========================================================= */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {isDashboardView ? (
              <>
                {/* Mobile Drawer Trigger */}
                <button
                  onClick={toggleMobileOpen}
                  className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  title={t("Ouvrir le menu", "Open menu")}
                >
                  <Menu className="w-5 h-5" />
                </button>

                {/* Desktop Sidebar Toggle Button */}
                <button
                  onClick={toggleCollapse}
                  className="hidden md:flex p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  title={isCollapsed ? t("Déplier la barre latérale", "Expand sidebar") : t("Replier la barre latérale", "Collapse sidebar")}
                >
                  <PanelLeft className="w-5 h-5" />
                </button>

                {/* Store Identity, Custom Logo & Country */}
                <div className="flex items-center gap-2.5">
                  {store?.logoUrl ? (
                    <img
                      src={store.logoUrl}
                      alt={store.name}
                      className="w-9 h-9 rounded-xl object-cover border border-slate-200 shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-sm shadow-blue-500/20 shrink-0">
                      <StoreIcon className="w-4 h-4" />
                    </div>
                  )}

                  <div>
                    <div className="flex items-center gap-1.5">
                      <h1 className="font-black text-slate-900 leading-tight text-sm sm:text-base truncate max-w-[140px] sm:max-w-[220px]">
                        {store?.name || tenant?.name || "Kuettu Shop"}
                      </h1>

                      {/* Country Flag */}
                      {activeCountry && (
                        <span className="text-xs" title={`${t("Pays :", "Country:")} ${activeCountry.name}`}>
                          {activeCountry.flag}
                        </span>
                      )}

                      {(() => {
                        const trialInfo = getTenantTrialInfo(tenant);
                        const isFree = plan === "FREE";
                        const planLabel =
                          plan === "BUSINESS"
                            ? "Business"
                            : plan === "PRO"
                            ? "Pro"
                            : plan === "BASIC"
                            ? "Basic"
                            : trialInfo.isTrialExpired
                            ? t("Essai Expiré", "Trial Expired")
                            : `${t("Essai", "Trial")} (${trialInfo.daysRemaining}${t("j", "d")})`;

                        const badgeColor =
                          plan === "BUSINESS"
                            ? "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                            : plan === "PRO"
                            ? "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                            : plan === "BASIC"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                            : trialInfo.isTrialExpired
                            ? "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100 font-black animate-pulse"
                            : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 font-bold";

                        return isOwner ? (
                          <Link
                            href="/billing"
                            className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border transition-all ${badgeColor}`}
                            title={t("Gérer mon abonnement", "Manage subscription")}
                          >
                            {planLabel}
                          </Link>
                        ) : (
                          <span
                            className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${badgeColor}`}
                          >
                            {planLabel}
                          </span>
                        );
                      })()}
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                      <span className="font-semibold text-slate-800">{user?.name || store?.name}</span>
                      <span>•</span>
                      <span className="font-semibold text-blue-700">
                        {user?.role === "OWNER"
                          ? t("Gérant", "Owner")
                          : user?.role === "MANAGER"
                          ? "Manager"
                          : user?.role === "CASHIER"
                          ? t("Caissier", "Cashier")
                          : user?.role === "WAITER"
                          ? t("Serveur(se)", "Waiter")
                          : t("Utilisateur", "User")}
                      </span>
                    </div>
                  </div>

                  {/* Business Plan Multi-Store Switcher */}
                  {plan === "BUSINESS" && stores.length > 1 && (
                    <div className="hidden lg:flex items-center ml-2 pl-2 border-l border-slate-200">
                      <select
                        value={store?.id || ""}
                        onChange={(e) => selectStore(e.target.value)}
                        className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-950 rounded-xl text-xs font-bold border border-indigo-200 outline-none cursor-pointer max-w-[180px] truncate"
                        title={t("Changer de commerce actif", "Switch active store")}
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
              </>
            ) : (
              /* Public Brand Logo */
              <Link href="/" className="flex items-center gap-2.5">
                <img
                  src="/images/logo.png"
                  alt="Kuettu Global POS"
                  className="h-8 sm:h-9 w-auto object-contain"
                />
              </Link>
            )}
          </div>

          {/* ========================================================= */}
          {/* CENTER SECTION: Public Landing Links (When on landing page) */}
          {/* ========================================================= */}
          {isLandingPage && (
            <nav className="hidden lg:flex items-center gap-1 bg-slate-100/80 p-1 rounded-2xl border border-slate-200/80">
              {publicNavItems.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-600 hover:text-blue-600 hover:bg-white transition-all"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          )}

          {/* ========================================================= */}
          {/* RIGHT SECTION */}
          {/* ========================================================= */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <LanguageToggle compact />

            {/* Quick Actions for authenticated users on wide screens in dashboard */}
            {isDashboardView && !isWaiter && canAccess("canPerformCashClosing") && (
              <button
                onClick={() => setIsCashClosingOpen(true)}
                className="hidden 2xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition-all"
                title={t("Clôture de Caisse Journalière (Ticket Z)", "Daily Cash Closing (Z-Report)")}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>{t("Ticket Z", "Z-Report")}</span>
              </button>
            )}

            {/* Online / Offline Status Badge */}
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                isOnline
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-300"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isOnline ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              <span className="hidden sm:inline">{isOnline ? t("En ligne", "Online") : t("Hors-ligne", "Offline")}</span>
            </div>

            {isDashboardView ? (
              <>
                {/* Synchro Button (Visible on md+ - on mobile it is in the left sidebar drawer under the menu) */}
                <button
                  onClick={handleSyncClick}
                  disabled={isSyncing}
                  className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-xs touch-press ${
                    pendingCount > 0
                      ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/20 animate-pulse"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200/80"
                  }`}
                  title={t("Synchronisation Cloud", "Cloud Sync")}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-blue-500" : "text-slate-500"}`} />
                  <span>{isSyncing ? t("Synchro...", "Syncing...") : t("Synchro", "Sync")}</span>
                  {pendingCount > 0 && (
                    <span className="bg-amber-400 text-slate-950 px-1.5 py-0.2 rounded-full text-[10px] font-black">
                      {pendingCount}
                    </span>
                  )}
                </button>

                {/* Restore Owner Button if in Simulation */}
                {isSimulating && (
                  <button
                    onClick={async () => {
                      const res = await restoreOwnerRole();
                      if (res.success) {
                        router.push("/owner");
                      }
                    }}
                    className="py-1.5 px-2.5 sm:px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-extrabold text-xs shadow-xs transition-all flex items-center gap-1.5 touch-press"
                    title={t("Restaurer l'accès Propriétaire et quitter la simulation", "Restore Owner access and exit simulation")}
                  >
                    <Crown className="w-3.5 h-3.5 text-amber-100 animate-pulse" />
                    <span className="hidden sm:inline">{t("Restaurer Gérant", "Restore Owner")}</span>
                  </button>
                )}

                {/* Verrouiller (Lock Terminal - Desktop) */}
                <button
                  onClick={handleLockClick}
                  className="hidden md:flex py-1.5 px-2.5 sm:px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 border border-slate-200/80 transition-all text-xs font-bold items-center gap-1.5 touch-press"
                  title={t("Verrouiller l'écran (Code PIN)", "Lock Screen (PIN)")}
                >
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>{t("Verrouiller", "Lock")}</span>
                </button>

                {/* Déconnecter (Logout - Desktop) */}
                <button
                  onClick={handleLogoutClick}
                  className="hidden md:flex py-1.5 px-2.5 sm:px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-all text-xs font-bold items-center gap-1.5 touch-press"
                  title={t("Fermer la session", "Sign out")}
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-600" />
                  <span>{t("Déconnexion", "Sign Out")}</span>
                </button>

                {/* Quick Lock PIN button on mobile */}
                <button
                  onClick={handleLockClick}
                  className="md:hidden p-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold flex items-center justify-center transition-colors"
                  title={t("Verrouiller la caisse", "Lock register")}
                >
                  <Lock className="w-4 h-4" />
                </button>
              </>
            ) : isLandingPage && isAuthenticated ? (
              /* Landing Page with Active Session */
              <>
                <Link
                  href="/pos"
                  className="py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/25 transition-all flex items-center gap-1.5 touch-press"
                >
                  <StoreIcon className="w-3.5 h-3.5" />
                  <span>{t("Accéder à ma Caisse", "Open My POS")}</span>
                </Link>

                <button
                  onClick={handleLogoutClick}
                  className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 transition-all text-xs font-bold flex items-center gap-1.5"
                  title={t("Fermer la session", "Sign out")}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t("Déconnexion", "Sign Out")}</span>
                </button>
              </>
            ) : (
              /* Guest Actions */
              <>
                <Link
                  href="/auth/login"
                  className="py-2 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5 text-blue-600" />
                  <span>{t("Connexion PIN", "PIN Sign In")}</span>
                </Link>

                <Link
                  href="/auth/register"
                  className="py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/25 transition-all flex items-center gap-1.5 touch-press"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t("Créer Commerce", "Create Store")}</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Sync Toast Alert */}
        {syncToast && (
          <div className="absolute left-1/2 -translate-x-1/2 top-14 bg-slate-900/95 backdrop-blur-md text-white px-4 py-2 rounded-xl text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-top-2 duration-200 z-50 border border-slate-700 max-w-[90vw] text-center">
            {syncToast.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span className="truncate">{syncToast.message}</span>
          </div>
        )}
      </header>

      {/* Modals */}
      <CashReconciliationModal
        isOpen={isCashClosingOpen}
        onClose={() => setIsCashClosingOpen(false)}
      />

      <ExportReportModal
        isOpen={isExportReportOpen}
        onClose={() => setIsExportReportOpen(false)}
      />
    </>
  );
}

export default Navbar;
