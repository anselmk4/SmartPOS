"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db, DEFAULT_STORE_ID } from "@/lib/db/dexie-db";
import { useSync } from "@/lib/sync/sync-context";
import { useAuth } from "@/lib/auth/auth-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { PinLockScreen } from "@/components/auth/pin-lock-screen";
import { UpgradePromptModal } from "@/components/plans/upgrade-prompt-modal";
import ExportReportModal from "@/components/reports/export-report-modal";
import { CustomAdjustedReportModal } from "@/components/reports/custom-adjusted-report-modal";
import { EXPENSE_CATEGORIES } from "@/lib/shared/types";
import {
  TrendingUp,
  CreditCard,
  BookOpen,
  DollarSign,
  ShoppingCart,
  Package,
  ArrowUpRight,
  AlertTriangle,
  Receipt,
  Users,
  CheckCircle2,
  Clock,
  Sparkles,
  Lock,
  FileSpreadsheet,
  Building,
  Wallet,
  TrendingDown,
  Calendar,
  BarChart2,
  ChevronRight,
  Percent,
  Settings,
  Shield,
  FileCheck,
} from "lucide-react";

type TimeRange = "HOURLY" | "7_DAYS" | "30_DAYS" | "MONTHLY";

export default function DashboardPage() {
  const { user, tenant, store: authStore, stores, isAuthenticated, isLoading, isOwner, isManager, isCashier, isWaiter, plan, canAccess } = useAuth();
  const { formatMoney, rawCurrency } = useSync();
  const { t, isEn } = useLanguage();

  const currentStoreId = authStore?.id || DEFAULT_STORE_ID;
  const currentTenantId = tenant?.id;

  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isCustomAdjustedModalOpen, setIsCustomAdjustedModalOpen] = useState(false);
  const [timeRange, setTimeRange] = useState<TimeRange>("7_DAYS");
  const [topSectionView, setTopSectionView] = useState<"PRODUCTS" | "STAFF">("PRODUCTS");
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);

  // Live Queries
  const sales = useLiveQuery(async () => {
    if (!currentStoreId && !currentTenantId) return [];
    return await db.sales
      .filter((s) => (Boolean(currentStoreId) && s.storeId === currentStoreId) || (Boolean(currentTenantId) && s.tenantId === currentTenantId))
      .reverse()
      .sortBy("createdAt");
  }, [currentStoreId, currentTenantId]) || [];

  const storeUsers = useLiveQuery(async () => {
    if (!currentStoreId && !currentTenantId) return [];
    return await db.users
      .filter((u) => u.storeId === currentStoreId || Boolean(currentTenantId && u.tenantId === currentTenantId))
      .toArray();
  }, [currentStoreId, currentTenantId]) || [];

  const allTenantSales = useLiveQuery(async () => {
    if (!currentTenantId) return [];
    return await db.sales
      .filter((s) => Boolean(currentTenantId && s.tenantId === currentTenantId) || !s.tenantId)
      .toArray();
  }, [currentTenantId]) || [];

  const saleItems = useLiveQuery(() => db.saleItems.toArray()) || [];

  const products = useLiveQuery(async () => {
    if (!currentStoreId && !currentTenantId) return [];
    return await db.products
      .filter((p) => (Boolean(currentStoreId) && p.storeId === currentStoreId) || (Boolean(currentTenantId) && p.tenantId === currentTenantId))
      .toArray();
  }, [currentStoreId, currentTenantId]) || [];

  const customers = useLiveQuery(async () => {
    if (!currentStoreId && !currentTenantId) return [];
    return await db.customers
      .filter((c) => (Boolean(currentStoreId) && c.storeId === currentStoreId) || (Boolean(currentTenantId) && c.tenantId === currentTenantId))
      .toArray();
  }, [currentStoreId, currentTenantId]) || [];

  const expenses = useLiveQuery(async () => {
    if (!currentStoreId && !currentTenantId) return [];
    return await db.expenses
      .filter((e) => (Boolean(currentStoreId) && e.storeId === currentStoreId) || (Boolean(currentTenantId) && e.tenantId === currentTenantId))
      .toArray();
  }, [currentStoreId, currentTenantId]) || [];

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-100">
        <div className="text-center text-slate-400">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs">{t("Chargement du tableau de bord...", "Loading dashboard...")}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <PinLockScreen title={t("Tableau de Bord Verrouillé", "Dashboard Locked")} />;
  }

  const todayStr = new Date().toISOString().split("T")[0];
  const currentMonthStr = todayStr.substring(0, 7);

  // Sales & Revenue Calculations
  const todaySales = sales.filter((s) => s.createdAt.startsWith(todayStr));
  const todayRevenue = todaySales.reduce((acc, s) => acc + s.totalAmount, 0);
  const todayCashCollected = todaySales.reduce((acc, s) => acc + s.amountPaid, 0);
  const totalCustomerDebt = customers.reduce((acc, c) => acc + (c.currentDebtBalance > 0 ? c.currentDebtBalance : 0), 0);

  // Gross Margin Calculations
  const todayGrossProfit = (() => {
    const todaySaleIds = new Set(todaySales.map((s) => s.id));
    const relevantItems = saleItems.filter((it) => todaySaleIds.has(it.saleId));
    return relevantItems.reduce((acc, it) => {
      const marginPerItem = it.unitPrice - (it.costPrice || it.unitPrice * 0.8);
      return acc + marginPerItem * it.quantity;
    }, 0);
  })();

  // Expenses Calculations
  const todayExpensesTotal = expenses
    .filter((e) => e.expenseDate.startsWith(todayStr))
    .reduce((acc, e) => acc + e.amount, 0);

  const monthExpensesTotal = expenses
    .filter((e) => e.expenseDate.startsWith(currentMonthStr))
    .reduce((acc, e) => acc + e.amount, 0);

  // Net Profit (Marge Brute - Dépenses)
  const todayNetProfit = todayGrossProfit - todayExpensesTotal;

  // Month Sales & Profit
  const monthSales = sales.filter((s) => s.createdAt.startsWith(currentMonthStr));
  const monthRevenue = monthSales.reduce((acc, s) => acc + s.totalAmount, 0);
  const monthGrossProfit = (() => {
    const monthSaleIds = new Set(monthSales.map((s) => s.id));
    const relevantItems = saleItems.filter((it) => monthSaleIds.has(it.saleId));
    return relevantItems.reduce((acc, it) => {
      const marginPerItem = it.unitPrice - (it.costPrice || it.unitPrice * 0.8);
      return acc + marginPerItem * it.quantity;
    }, 0);
  })();
  const monthNetProfit = monthGrossProfit - monthExpensesTotal;

  // Payment methods breakdown
  const paymentBreakdown = (() => {
    const counts: Record<string, number> = {
      CASH: 0,
      MPESA: 0,
      AIRTEL_MONEY: 0,
      ORANGE_MONEY: 0,
      AFRIMONEY: 0,
      ILLICOCASH: 0,
      EQUITY_BCDC: 0,
      PEPELE_MOBILE: 0,
      WAVE: 0,
      MTN_MOMO: 0,
      MOOV_MONEY: 0,
      CREDIT: 0,
    };
    todaySales.forEach((s) => {
      counts[s.paymentMethod] = (counts[s.paymentMethod] || 0) + s.amountPaid;
    });
    return counts;
  })();

  // Low stock items
  const lowStockItems = products.filter((p) => p.stockQuantity <= p.minStockAlert).slice(0, 5);
  const canViewMargins = canAccess("canViewGrossProfitMargins");

  // =========================================================================
  // CHART DATA AGGREGATION ENGINE (Timeline Sales & Profits)
  // =========================================================================
  const chartData = useMemo(() => {
    const now = new Date();

    if (timeRange === "HOURLY") {
      // 12 2-hour buckets for today (00h-02h, 02h-04h, ..., 22h-24h)
      const hours = [
        "06h", "08h", "10h", "12h", "14h", "16h", "18h", "20h", "22h"
      ];
      return hours.map((hourLabel, idx) => {
        const targetHour = 6 + idx * 2;
        const bucketSales = todaySales.filter((s) => {
          const d = new Date(s.createdAt);
          const h = d.getHours();
          return h >= targetHour && h < targetHour + 2;
        });

        const rev = bucketSales.reduce((sum, s) => sum + s.totalAmount, 0);
        const saleIds = new Set(bucketSales.map((s) => s.id));
        const margin = saleItems
          .filter((it) => saleIds.has(it.saleId))
          .reduce((sum, it) => sum + (it.unitPrice - (it.costPrice || it.unitPrice * 0.8)) * it.quantity, 0);

        return {
          label: hourLabel,
          revenue: rev,
          margin: margin,
          expenses: 0,
          count: bucketSales.length,
        };
      });
    }

    if (timeRange === "7_DAYS") {
      // Last 7 days
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split("T")[0];
        const dayLabel = d.toLocaleDateString(isEn ? "en-US" : "fr-FR", { weekday: "short", day: "numeric" });

        const daySalesList = sales.filter((s) => s.createdAt.startsWith(dateStr));
        const rev = daySalesList.reduce((sum, s) => sum + s.totalAmount, 0);

        const saleIds = new Set(daySalesList.map((s) => s.id));
        const margin = saleItems
          .filter((it) => saleIds.has(it.saleId))
          .reduce((sum, it) => sum + (it.unitPrice - (it.costPrice || it.unitPrice * 0.8)) * it.quantity, 0);

        const exp = expenses
          .filter((e) => e.expenseDate.startsWith(dateStr))
          .reduce((sum, e) => sum + e.amount, 0);

        days.push({
          label: dayLabel,
          dateStr,
          revenue: rev,
          margin: margin,
          expenses: exp,
          count: daySalesList.length,
        });
      }
      return days;
    }

    if (timeRange === "30_DAYS") {
      // Last 30 days grouped every 3 days (10 points)
      const points = [];
      for (let i = 9; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i * 3);
        const startDay = new Date(d);
        startDay.setDate(startDay.getDate() - 2);

        const label = `${startDay.getDate()}-${d.getDate()} ${d.toLocaleDateString(isEn ? "en-US" : "fr-FR", { month: "short" })}`;

        const bucketSales = sales.filter((s) => {
          const sDate = new Date(s.createdAt);
          return sDate >= startDay && sDate <= d;
        });

        const rev = bucketSales.reduce((sum, s) => sum + s.totalAmount, 0);
        const saleIds = new Set(bucketSales.map((s) => s.id));
        const margin = saleItems
          .filter((it) => saleIds.has(it.saleId))
          .reduce((sum, it) => sum + (it.unitPrice - (it.costPrice || it.unitPrice * 0.8)) * it.quantity, 0);

        const bucketStartStr = startDay.toISOString().split("T")[0];
        const bucketEndStr = d.toISOString().split("T")[0];
        const exp = expenses
          .filter((e) => e.expenseDate >= bucketStartStr && e.expenseDate <= bucketEndStr)
          .reduce((sum, e) => sum + e.amount, 0);

        points.push({
          label,
          revenue: rev,
          margin,
          expenses: exp,
          count: bucketSales.length,
        });
      }
      return points;
    }

    // MONTHLY (12 Months of the current year)
    const monthNames = isEn
      ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
      : ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sept", "Oct", "Nov", "Déc"];
    const currentYear = now.getFullYear();

    return monthNames.map((mName, idx) => {
      const monthPrefix = `${currentYear}-${String(idx + 1).padStart(2, "0")}`;
      const mSales = sales.filter((s) => s.createdAt.startsWith(monthPrefix));
      const rev = mSales.reduce((sum, s) => sum + s.totalAmount, 0);

      const saleIds = new Set(mSales.map((s) => s.id));
      const margin = saleItems
        .filter((it) => saleIds.has(it.saleId))
        .reduce((sum, it) => sum + (it.unitPrice - (it.costPrice || it.unitPrice * 0.8)) * it.quantity, 0);

      const exp = expenses
        .filter((e) => e.expenseDate.startsWith(monthPrefix))
        .reduce((sum, e) => sum + e.amount, 0);

      return {
        label: mName,
        revenue: rev,
        margin,
        expenses: exp,
        count: mSales.length,
      };
    });
  }, [timeRange, todaySales, sales, saleItems, expenses, isEn]);

  // Max value for SVG scaling
  const maxChartValue = Math.max(
    ...chartData.map((d) => Math.max(d.revenue, d.margin || 0, d.expenses || 0)),
    1000
  );

  // Filter sales according to the selected time range for top stats
  const filteredSalesForTopStats = useMemo(() => {
    const now = new Date();
    if (timeRange === "HOURLY") {
      return sales.filter((s) => s.createdAt.startsWith(todayStr));
    }
    if (timeRange === "7_DAYS") {
      const start = new Date(now);
      start.setDate(start.getDate() - 7);
      return sales.filter((s) => new Date(s.createdAt) >= start);
    }
    if (timeRange === "30_DAYS") {
      const start = new Date(now);
      start.setDate(start.getDate() - 30);
      return sales.filter((s) => new Date(s.createdAt) >= start);
    }
    const currentYear = now.getFullYear().toString();
    return sales.filter((s) => s.createdAt.startsWith(currentYear));
  }, [sales, timeRange, todayStr]);

  // 1. Calculate Real Best Selling Products & Statistics filtered by timeRange
  const topProductsStats = useMemo(() => {
    const targetSaleIds = new Set(filteredSalesForTopStats.map((s) => s.id));
    const relevantItems = saleItems.filter((it) => targetSaleIds.has(it.saleId));

    const qtyByProduct: Record<string, { qty: number; revenue: number }> = {};
    relevantItems.forEach((it) => {
      if (!it.productId) return;
      if (!qtyByProduct[it.productId]) {
        qtyByProduct[it.productId] = { qty: 0, revenue: 0 };
      }
      qtyByProduct[it.productId].qty += it.quantity || 1;
      qtyByProduct[it.productId].revenue += (it.quantity || 1) * (it.unitPrice || 0);
    });

    const list = products.map((p) => {
      const stats = qtyByProduct[p.id] || { qty: 0, revenue: 0 };
      return {
        ...p,
        totalSold: stats.qty,
        totalRevenue: stats.revenue,
      };
    });

    // Sort by sales volume then revenue
    list.sort((a, b) => b.totalSold - a.totalSold || b.totalRevenue - a.totalRevenue);
    return list;
  }, [products, saleItems, filteredSalesForTopStats]);

  const bestSeller = topProductsStats[0] || (products[0] ? { ...products[0], totalSold: 0, totalRevenue: 0 } : null);

  // 2. Real Sellers, Servers & Roles in the store filtered by timeRange
  const topSellersList = useMemo(() => {
    const staffMap = new Map<string, { id: string; name: string; role: string; count: number; total: number }>();

    // Initialize known users from storeUsers
    storeUsers.forEach((u) => {
      staffMap.set(u.id, {
        id: u.id,
        name: u.name,
        role: u.role === "OWNER" ? t("Gérant Propriétaire", "Owner Manager") : u.role === "MANAGER" ? t("Gérant", "Manager") : u.role === "WAITER" ? t("Serveur", "Waiter") : t("Caissier", "Cashier"),
        count: 0,
        total: 0,
      });
    });

    // Fallback active user if not in list
    if (user?.id && !staffMap.has(user.id)) {
      staffMap.set(user.id, {
        id: user.id,
        name: user.name,
        role: isOwner ? t("Gérant Propriétaire", "Owner Manager") : isCashier ? t("Caissier Principal", "Head Cashier") : isWaiter ? t("Serveur", "Waiter") : t("Responsable Caisse", "Cashier Manager"),
        count: 0,
        total: 0,
      });
    }

    // Aggregate sales in the time period
    filteredSalesForTopStats.forEach((s) => {
      const sellerId = s.userId || user?.id || "default";
      if (staffMap.has(sellerId)) {
        const entry = staffMap.get(sellerId)!;
        entry.count += 1;
        entry.total += s.totalAmount;
      } else {
        staffMap.set(sellerId, {
          id: sellerId,
          name: s.userId ? `${t("Utilisateur", "User")} (${sellerId.slice(0, 5)})` : (user?.name || t("Caisse Principale", "Main Register")),
          role: t("Vendeur / Caissier", "Seller / Cashier"),
          count: 1,
          total: s.totalAmount,
        });
      }
    });

    const list = Array.from(staffMap.values());
    list.sort((a, b) => b.total - a.total || b.count - a.count);
    return list;
  }, [filteredSalesForTopStats, storeUsers, user, isOwner, isCashier, isWaiter, t]);

  // 3. Dynamic Smooth SVG Wave Path from real `chartData`
  const { wavePath, areaPath } = useMemo(() => {
    if (!chartData || chartData.length === 0) {
      return {
        wavePath: "M 0,85 Q 150,85 300,85",
        areaPath: "M 0,85 Q 150,85 300,85 L 300,100 L 0,100 Z",
      };
    }

    const maxVal = Math.max(...chartData.map((d) => d.revenue), 1);
    const n = chartData.length;
    const pts = chartData.map((d, i) => {
      const x = n === 1 ? 150 : (i / (n - 1)) * 300;
      const y = maxVal > 0 ? 88 - (d.revenue / maxVal) * 70 : 88;
      return { x, y };
    });

    if (pts.length === 1) {
      return {
        wavePath: `M 0,${pts[0].y} L 300,${pts[0].y}`,
        areaPath: `M 0,${pts[0].y} L 300,${pts[0].y} L 300,100 L 0,100 Z`,
      };
    }

    let dWave = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      dWave += ` C ${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    }

    const dArea = `${dWave} L ${pts[pts.length - 1].x.toFixed(1)},100 L ${pts[0].x.toFixed(1)},100 Z`;
    return { wavePath: dWave, areaPath: dArea };
  }, [chartData]);

  // Period totals
  const periodTotalRevenue = useMemo(() => {
    return chartData.reduce((sum, d) => sum + d.revenue, 0);
  }, [chartData]);

  const periodTotalSalesCount = useMemo(() => {
    return chartData.reduce((sum, d) => sum + d.count, 0);
  }, [chartData]);

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-100">
        <div className="text-center text-slate-400">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs">{t("Chargement du bilan financier...", "Loading financial report...")}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <PinLockScreen title={t("Bilan Financier Verrouillé", "Financial Report Locked")} />;
  }

  if (!isOwner && !isManager) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full p-6 bg-white rounded-3xl border border-slate-200 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">{t("Accès Réservé au Gérant", "Manager Access Only")}</h3>
          <p className="text-xs text-slate-500">
            {t("Le bilan financier, les marges et les statistiques sont réservés au Gérant ou Manager.", "Financial reports, margins, and statistics are reserved for the Owner or Manager.")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-5 flex flex-col space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-sm">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
            {t("Bilan Financier & Bénéfices", "Financial Report & Profits")}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t("Boutique :", "Store:")} <b className="text-slate-800">{authStore?.name || tenant?.name}</b>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/expenses"
            className="py-2.5 px-4 rounded-2xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs flex items-center gap-2 border border-red-200 transition-all touch-press"
          >
            <Wallet className="w-4 h-4" />
            <span>{t("Gérer Dépenses", "Manage Expenses")}</span>
          </Link>

          {isOwner && canAccess("canAccessCustomDeclarativeReport") && (
            <button
              onClick={() => setIsCustomAdjustedModalOpen(true)}
              className="py-2.5 px-3.5 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs flex items-center gap-1.5 border border-amber-200 transition-all touch-press"
              title={t("Générer un bilan personnalisé de conformité d'exploitation (Réservé Propriétaire Pro & Business)", "Generate a custom operating compliance report (Pro & Business Owner Only)")}
            >
              <FileCheck className="w-4 h-4 text-amber-600" />
              <span>{t("Bilan Personnalisé", "Custom Report")}</span>
            </button>
          )}

          {canAccess("canExportReports") && (
            <button
              onClick={() => setIsExportModalOpen(true)}
              className="py-2.5 px-4 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center gap-2 border border-indigo-200 transition-all touch-press"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t("Export Comptable", "Accounting Export")}</span>
            </button>
          )}

          <Link
            href="/pos"
            className="py-2.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-2 shadow-md shadow-blue-600/20 transition-all touch-press"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>{t("Ouvrir Caisse", "Open POS")}</span>
          </Link>
        </div>
      </div>

      {/* Multi-Store Aggregate Bar (Business Plan) */}
      {plan === "BUSINESS" && stores.length > 1 && (
        <div className="bg-indigo-950 text-white rounded-3xl p-4 sm:p-5 shadow-lg border border-indigo-900">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Building className="w-5 h-5 text-indigo-400" />
              <h3 className="font-extrabold text-sm sm:text-base">{t("Consolidation Réseau Multi-Boutiques", "Multi-Store Network Consolidation")} ({stores.length} {t("Magasins", "Stores")})</h3>
            </div>
            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-300 border border-indigo-500/40">
              {t("Business Réseau", "Business Network")}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {stores.map((s) => {
              const storeSales = allTenantSales.filter((sal) => sal.storeId === s.id && sal.createdAt.startsWith(todayStr));
              const rev = storeSales.reduce((acc, it) => acc + it.totalAmount, 0);
              return (
                <div key={s.id} className="bg-white/10 p-3 rounded-2xl border border-white/10">
                  <div className="text-slate-300 font-medium truncate">{s.name}</div>
                  <div className="text-base sm:text-lg font-black text-white mt-1">{formatMoney(rev)}</div>
                  <div className="text-[10px] text-indigo-300">{storeSales.length} {t("ventes aujourd'hui", "sales today")}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Revenue */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
              {t("Ventes (Aujourd'hui)", "Sales (Today)")}
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900">
            {formatMoney(todayRevenue)}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            {todaySales.length} {isEn ? (todaySales.length > 1 ? "transactions" : "transaction") : `transaction${todaySales.length > 1 ? "s" : ""}`}
          </p>
        </div>

        {/* Gross Profit Margin */}
        <div
          onClick={() => !canViewMargins && setIsUpgradeModalOpen(true)}
          className={`bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between relative transition-all ${
            !canViewMargins ? "cursor-pointer hover:border-blue-300 hover:shadow-md" : ""
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              {t("Marge Brute (Jour)", "Gross Margin (Today)")}
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          {canViewMargins ? (
            <>
              <div className="text-xl sm:text-2xl font-black text-emerald-600">
                +{formatMoney(todayGrossProfit)}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{t("Ventes - Coût d'achat", "Sales - Cost of Goods")}</p>
            </>
          ) : (
            <div className="py-1">
              <div className="text-lg font-black text-slate-400 blur-sm select-none">
                +125 000 FC
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 mt-1">
                <Lock className="w-3 h-3" />
                <span>{t("Débloquer avec Pro", "Unlock with Pro")}</span>
              </span>
            </div>
          )}
        </div>

        {/* Dépenses (Expenses) */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-red-200/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-red-800">
              {t("Dépenses (Jour)", "Expenses (Today)")}
            </span>
            <div className="w-8 h-8 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-black text-red-600">
            -{formatMoney(todayExpensesTotal)}
          </div>
          <Link
            href="/expenses"
            className="text-[11px] text-red-600 font-bold hover:underline flex items-center gap-1 mt-1"
          >
            <span>{t("Détail des frais", "Expense details")}</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>
        </div>

        {/* Bénéfice Net Réel = Marge Brute - Dépenses */}
        <div
          onClick={() => !canViewMargins && setIsUpgradeModalOpen(true)}
          className={`bg-white rounded-3xl p-4 sm:p-5 border shadow-sm flex flex-col justify-between relative transition-all ${
            todayNetProfit >= 0 ? "border-emerald-200" : "border-rose-300"
          } ${!canViewMargins ? "cursor-pointer" : ""}`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900">
              {t("Bénéfice Net Réel (Jour)", "Actual Net Profit (Today)")}
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>

          {canViewMargins ? (
            <>
              <div
                className={`text-xl sm:text-2xl font-black ${
                  todayNetProfit >= 0 ? "text-indigo-700" : "text-rose-600"
                }`}
              >
                {todayNetProfit >= 0 ? "+" : ""}
                {formatMoney(todayNetProfit)}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{t("Marge brute - Dépenses", "Gross Margin - Expenses")}</p>
            </>
          ) : (
            <div className="py-1">
              <div className="text-lg font-black text-slate-400 blur-sm select-none">
                +95 000 FC
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 mt-1">
                <Lock className="w-3 h-3" />
                <span>{t("Débloquer avec Pro", "Unlock with Pro")}</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* HERO DUAL CARDS (Weekly Stats Wave Chart + Top Products & Sellers Table) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT CARD: Weekly Stats & Wave Chart with Clear X & Y Axes */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-slate-100/90 shadow-modern flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900 text-lg sm:text-xl">{t("Évolution des Ventes", "Sales Trend")}</h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  {timeRange === "7_DAYS"
                    ? t("7 derniers jours (Chiffre d'Affaires)", "Last 7 days (Revenue)")
                    : timeRange === "30_DAYS"
                    ? t("30 derniers jours (Chiffre d'Affaires)", "Last 30 days (Revenue)")
                    : timeRange === "HOURLY"
                    ? t("Heure par heure aujourd'hui", "Hour by hour today")
                    : t("Évolution annuelle", "Annual trend")}
                </p>
              </div>
              <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
                {formatMoney(periodTotalRevenue)}
              </span>
            </div>

            {/* Complete Legible Financial Chart with X & Y Axes */}
            <div className="relative pt-4 pb-2">
              {/* Top/Max Y-Axis Indicator */}
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400 pb-1">
                <span>{t("Ordonnée (Y) : Montants", "Y-Axis: Amounts")}</span>
                <span className="font-bold text-slate-600">{t("Max :", "Max:")} {formatMoney(Math.max(...chartData.map((d) => d.revenue), 1000))}</span>
              </div>

              {/* Chart Container with Gridlines & Y-Axis */}
              <div className="relative h-44 w-full flex">
                {/* Y-Axis Labels Column */}
                <div className="w-16 h-full flex flex-col justify-between pr-2 text-right text-[9px] font-bold text-slate-400 shrink-0 select-none">
                  <span>{formatMoney(Math.max(...chartData.map((d) => d.revenue), 1000))}</span>
                  <span>{formatMoney(Math.round(Math.max(...chartData.map((d) => d.revenue), 1000) * 0.5))}</span>
                  <span>0</span>
                </div>

                {/* Main Graph Area */}
                <div className="relative flex-1 h-full border-l border-b border-slate-200">
                  {/* Horizontal Gridlines */}
                  <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                    <div className="border-b border-dashed border-slate-200/80 w-full" />
                    <div className="border-b border-dashed border-slate-200/80 w-full" />
                    <div className="border-b border-solid border-slate-300 w-full" />
                  </div>

                  {/* SVG Wave Curve */}
                  <svg viewBox="0 0 300 100" className="absolute inset-0 w-full h-full overflow-visible" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="waveGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill="url(#waveGrad)" className="transition-all duration-500" />
                    <path d={wavePath} fill="none" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" className="transition-all duration-500" />
                  </svg>

                  {/* Interactive Columns & Dots */}
                  <div className="absolute inset-0 flex items-end justify-between px-1">
                    {chartData.map((d, idx) => {
                      const maxVal = Math.max(...chartData.map((it) => it.revenue), 1000);
                      const heightPct = maxVal > 0 ? Math.max(8, (d.revenue / maxVal) * 100) : 8;
                      const isHovered = hoveredPointIndex === idx;

                      return (
                        <div
                          key={d.label}
                          onMouseEnter={() => setHoveredPointIndex(idx)}
                          onMouseLeave={() => setHoveredPointIndex(null)}
                          className="flex-1 h-full flex flex-col justify-end items-center relative group cursor-pointer"
                        >
                          {/* Tooltip on Hover */}
                          {isHovered && (
                            <div className="absolute bottom-full mb-3 z-30 bg-slate-900 text-white p-2.5 rounded-2xl shadow-xl text-left text-xs whitespace-nowrap pointer-events-none animate-in fade-in zoom-in-95 duration-150">
                              <div className="font-bold text-slate-300 pb-1 border-b border-slate-700">
                                {d.label}
                              </div>
                              <div className="mt-1 space-y-0.5 text-[11px]">
                                <div className="text-blue-400 font-bold">{t("Ventes :", "Sales:")} {formatMoney(d.revenue)} ({d.count} {t("fac.", "inv.")})</div>
                                {canViewMargins && (
                                  <div className="text-emerald-400 font-semibold">{t("Marge :", "Margin:")} +{formatMoney(d.margin || 0)}</div>
                                )}
                                {d.expenses !== undefined && d.expenses > 0 && (
                                  <div className="text-red-400 font-semibold">{t("Dépenses :", "Expenses:")} -{formatMoney(d.expenses)}</div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Interactive Bar */}
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full max-w-[20px] rounded-t-lg transition-all ${
                              isHovered
                                ? "bg-blue-600 shadow-md shadow-blue-500/40 scale-x-110"
                                : "bg-blue-500/20 hover:bg-blue-500/50"
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* X-Axis Labels (Abscisses / Dates & Heures) */}
              <div className="flex justify-between pl-16 pt-2 text-[10px] font-semibold text-slate-500">
                {chartData.map((d) => (
                  <span key={d.label} className="truncate text-center flex-1 px-0.5">
                    {d.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Metric Rows with Pastel Square Icons based on Real Data */}
          <div className="space-y-3 pt-2">
            {/* Row 1: Top Sales Volume */}
            <div className="flex items-center justify-between p-2.5 rounded-2xl hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100/60">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">{t("Total Ventes Réalisées", "Total Completed Sales")}</div>
                  <div className="text-[11px] text-slate-400 font-medium">
                    {periodTotalSalesCount > 0 ? (isEn ? `${periodTotalSalesCount} invoice${periodTotalSalesCount > 1 ? "s" : ""} issued` : `${periodTotalSalesCount} facture${periodTotalSalesCount > 1 ? "s" : ""} émise${periodTotalSalesCount > 1 ? "s" : ""}`) : t("Aucune vente enregistrée", "No sales recorded")}
                  </div>
                </div>
              </div>
              <span className="badge-pastel-blue text-xs font-bold px-2.5 py-1 rounded-xl">
                +{periodTotalSalesCount}
              </span>
            </div>

            {/* Row 2: Real Best Seller Product */}
            <div className="flex items-center justify-between p-2.5 rounded-2xl hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100/60">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {bestSeller?.name || t("Article Phare", "Top Product")}
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium truncate">
                    {bestSeller?.totalSold ? `${bestSeller.totalSold} ${t("unités vendues", "units sold")} (${formatMoney(bestSeller.totalRevenue)})` : t("En attente de commandes", "Waiting for orders")}
                  </div>
                </div>
              </div>
              <span className="badge-pastel-green text-xs font-bold px-2.5 py-1 rounded-xl shrink-0">
                +{bestSeller?.totalSold || 0}
              </span>
            </div>

            {/* Row 3: Real Customers count */}
            <div className="flex items-center justify-between p-2.5 rounded-2xl hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100/60">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">{t("Clients & Portefeuille", "Customers & Portfolio")}</div>
                  <div className="text-[11px] text-slate-400 font-medium">
                    {customers.length > 0 ? `${customers.length} ${t("clients enregistrés", "registered customers")}` : t("Comptoir passager", "Walk-in counter")}
                  </div>
                </div>
              </div>
              <span className="badge-pastel-amber text-xs font-bold px-2.5 py-1 rounded-xl">
                +{customers.length || 0}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT CARD: Dynamic Top Products & Real Store Staff Performance Table */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-100/90 shadow-modern flex flex-col justify-between space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100/80 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-slate-900 text-lg sm:text-xl">
                  {topSectionView === "PRODUCTS" ? t("Top Articles Vendus", "Top Selling Products") : t("Classement Ventes par Utilisateur", "Sales Ranking by Staff")}
                </h3>
                {topSectionView === "STAFF" && topSellersList[0]?.total > 0 && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300">
                    🏆 {t("1er :", "1st:")} {topSellersList[0].name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                {topSectionView === "PRODUCTS"
                  ? t("Classement des articles les plus vendus selon la période", "Ranking of best-selling products for the selected period")
                  : t("Performance des serveurs, caissiers et gérants du commerce", "Performance of waiters, cashiers, and store managers")}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {/* Toggle Products vs Staff */}
              <div className="flex p-0.5 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setTopSectionView("PRODUCTS")}
                  className={`py-1 px-2.5 rounded-lg text-xs font-bold transition-all ${
                    topSectionView === "PRODUCTS"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {t("Articles", "Products")}
                </button>
                <button
                  type="button"
                  onClick={() => setTopSectionView("STAFF")}
                  className={`py-1 px-2.5 rounded-lg text-xs font-bold transition-all ${
                    topSectionView === "STAFF"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  {t("Serveurs & Caissiers", "Waiters & Cashiers")}
                </button>
              </div>

              {/* Time Range Selector */}
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value as TimeRange)}
                className="bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200/80 outline-none cursor-pointer"
              >
                <option value="7_DAYS">{t("Cette Semaine (7j)", "This Week (7d)")}</option>
                <option value="30_DAYS">{t("Ce Mois (30j)", "This Month (30d)")}</option>
                <option value="HOURLY">{t("Aujourd'hui", "Today")}</option>
                <option value="MONTHLY">{t("Année en cours", "Current Year")}</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {topSectionView === "PRODUCTS" ? (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 font-semibold border-b border-slate-100/80 text-[11px]">
                    <th className="pb-3 pl-1 font-semibold w-12 text-center">#</th>
                    <th className="pb-3 font-semibold">{t("Désignation de l'Article", "Product Name")}</th>
                    <th className="pb-3 font-semibold">{t("Prix Unitaire", "Unit Price")}</th>
                    <th className="pb-3 font-semibold text-center">{t("Unités Vendues", "Units Sold")}</th>
                    <th className="pb-3 pr-1 text-right font-semibold">{t("Chiffre d'Affaires", "Revenue")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/70">
                  {(topProductsStats.length > 0 ? topProductsStats.slice(0, 5) : []).map((p, idx) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors group">
                      <td className="py-3 pl-1 text-center font-mono font-bold text-slate-400">
                        {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}`}
                      </td>
                      <td className="py-3">
                        <div className="font-bold text-slate-900">{p.name}</div>
                        <div className="text-[10px] text-slate-400">{p.category || t("Général", "General")}</div>
                      </td>
                      <td className="py-3 font-mono font-medium text-slate-600">
                        {formatMoney(p.unitPrice)}
                      </td>
                      <td className="py-3 text-center">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black bg-blue-50 text-blue-700 border border-blue-200">
                          {p.totalSold} {isEn ? (p.totalSold > 1 ? "units" : "unit") : `unité${p.totalSold > 1 ? "s" : ""}`}
                        </span>
                      </td>
                      <td className="py-3 pr-1 text-right font-black text-slate-900">
                        {formatMoney(p.totalRevenue)}
                      </td>
                    </tr>
                  ))}
                  {topProductsStats.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        {t("Aucun article vendu pendant cette période", "No products sold during this period")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-slate-400 font-semibold border-b border-slate-100/80 text-[11px]">
                    <th className="pb-3 pl-1 font-semibold w-12 text-center">#</th>
                    <th className="pb-3 font-semibold">{t("Utilisateur / Serveur / Caissier", "User / Waiter / Cashier")}</th>
                    <th className="pb-3 font-semibold">{t("Rôle", "Role")}</th>
                    <th className="pb-3 font-semibold text-center">{t("Nb Ventes", "Sales Count")}</th>
                    <th className="pb-3 pr-1 text-right font-semibold">{t("Total Réalisé", "Total Sales")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/70">
                  {topSellersList.map((staff, idx) => {
                    const initials = staff.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();

                    const avatarGradients = [
                      "from-blue-500 to-indigo-600",
                      "from-emerald-500 to-teal-600",
                      "from-amber-500 to-orange-600",
                      "from-purple-500 to-pink-600",
                    ];
                    const bgGradient = avatarGradients[idx % avatarGradients.length];

                    return (
                      <tr key={staff.id} className="hover:bg-slate-50/80 transition-colors group">
                        <td className="py-3 pl-1 text-center font-mono font-bold text-slate-400">
                          {idx === 0 && staff.total > 0 ? "🥇" : idx === 1 && staff.total > 0 ? "🥈" : idx === 2 && staff.total > 0 ? "🥉" : `${idx + 1}`}
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-8 h-8 rounded-full bg-gradient-to-tr ${bgGradient} text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0`}>
                              {initials || "US"}
                            </div>
                            <div className="font-bold text-slate-900">{staff.name}</div>
                          </div>
                        </td>
                        <td className="py-3">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            staff.role.includes("Serveur") || staff.role.includes("Waiter")
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : staff.role.includes("Caissier") || staff.role.includes("Cashier")
                              ? "bg-purple-50 text-purple-800 border-purple-200"
                              : "bg-blue-50 text-blue-800 border-blue-200"
                          }`}>
                            {staff.role}
                          </span>
                        </td>
                        <td className="py-3 text-center font-mono font-bold text-slate-700">
                          {staff.count} {isEn ? (staff.count > 1 ? "sales" : "sale") : `vente${staff.count > 1 ? "s" : ""}`}
                        </td>
                        <td className="py-3 pr-1 text-right font-black text-slate-900">
                          {formatMoney(staff.total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Floating Action Settings Button (Matches Reference Blue Button) */}
      <Link
        href="/settings"
        className="fixed bottom-6 right-6 w-12 h-12 rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-floating flex items-center justify-center transition-all touch-press z-40"
        title={t("Paramètres & Configuration", "Settings & Configuration")}
      >
        <Settings className="w-5 h-5 animate-spin-slow" />
      </Link>

      {/* Grid Bottom: Cash Flow Breakdown & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Payment Breakdown */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col">
          <h3 className="font-bold text-slate-900 text-sm sm:text-base mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>{t("Répartition des Encaissements", "Payment Breakdown")}</span>
          </h3>

          <div className="space-y-2 flex-1 justify-center flex flex-col">
            {[
              { label: t("Espèces (Cash)", "Cash"), amount: paymentBreakdown.CASH, color: "bg-blue-600", isCash: true },
              { label: "M-Pesa (Vodacom)", amount: paymentBreakdown.MPESA, color: "bg-red-600" },
              { label: "Airtel Money", amount: paymentBreakdown.AIRTEL_MONEY, color: "bg-rose-600" },
              { label: "Orange Money", amount: paymentBreakdown.ORANGE_MONEY, color: "bg-orange-500" },
              { label: "Afrimoney", amount: paymentBreakdown.AFRIMONEY, color: "bg-purple-600" },
              { label: "IlliCo Cash (Rawbank)", amount: paymentBreakdown.ILLICOCASH, color: "bg-sky-600" },
              { label: "Equity BCDC", amount: paymentBreakdown.EQUITY_BCDC, color: "bg-amber-700" },
              { label: "Pepele Mobile (TMB)", amount: paymentBreakdown.PEPELE_MOBILE, color: "bg-emerald-600" },
            ].filter((m) => m.amount > 0 || m.isCash).map((m) => {
              const pct = todayCashCollected > 0 ? Math.round((m.amount / todayCashCollected) * 100) : 0;
              return (
                <div key={m.label} className="bg-slate-50 p-2.5 rounded-2xl border border-slate-100">
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span className="text-slate-700">{m.label}</span>
                    <span className="text-slate-900 font-bold">{formatMoney(m.amount)} ({pct}%)</span>
                  </div>
                  <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                    <div className={`h-full ${m.color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>{t("Articles en Rupture Proche", "Low Stock Products")}</span>
            </h3>
            <Link
              href="/inventory"
              className="text-xs text-blue-600 font-bold hover:underline flex items-center gap-0.5"
            >
              <span>{t("Voir tout", "View all")}</span>
              <ArrowUpRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="flex-1 space-y-2">
            {lowStockItems.length === 0 ? (
              <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-slate-400 text-center">
                <CheckCircle2 className="w-8 h-8 text-blue-500 mb-1" />
                <p className="text-xs font-medium text-slate-700">{t("Stock optimal", "Optimal stock")}</p>
                <p className="text-[11px]">{t("Aucun article sous le seuil d'alerte", "No items below alert threshold")}</p>
              </div>
            ) : (
              lowStockItems.map((p) => (
                <div
                  key={p.id}
                  className="bg-amber-50/60 p-2.5 rounded-2xl border border-amber-200 flex items-center justify-between"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-xs text-slate-800 truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500">{formatMoney(p.unitPrice)}</div>
                  </div>
                  <span className="text-xs font-black text-amber-800 bg-amber-200/80 px-2 py-0.5 rounded-lg whitespace-nowrap">
                    {t("Reste :", "Left:")} {p.stockQuantity}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Simplified Financial Statement summary */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 rounded-3xl p-5 text-white shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">
                {t("Compte de Résultat (Mois)", "Income Statement (Month)")}
              </span>
              <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded-full text-slate-300">
                {new Date().toLocaleDateString(isEn ? "en-US" : "fr-FR", { month: "long", year: "numeric" })}
              </span>
            </div>

            <div className="space-y-2 text-xs pt-1">
              <div className="flex justify-between py-1 border-b border-white/10">
                <span className="text-slate-300">{t("Chiffre d'Affaires Brut", "Gross Revenue")}</span>
                <span className="font-bold text-white">{formatMoney(monthRevenue)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span className="text-slate-300">{t("Marge Brute Générée", "Gross Margin Generated")}</span>
                <span className="font-bold text-emerald-400">+{formatMoney(monthGrossProfit)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/10">
                <span className="text-slate-300">{t("Total Dépenses d'Exploitation", "Total Operating Expenses")}</span>
                <span className="font-bold text-red-400">-{formatMoney(monthExpensesTotal)}</span>
              </div>
              <div className="flex justify-between pt-2">
                <span className="font-extrabold text-sm text-white">{t("Résultat Net Réel", "Actual Net Profit")}</span>
                <span className={`font-black text-base ${monthNetProfit >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {monthNetProfit >= 0 ? "+" : ""}{formatMoney(monthNetProfit)}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-700 flex items-center justify-between">
            <Link
              href="/expenses"
              className="text-xs font-bold text-white bg-slate-700 hover:bg-slate-600 px-3.5 py-2 rounded-xl transition-all"
            >
              {t("Gérer Dépenses →", "Manage Expenses →")}
            </Link>
          </div>
        </div>
      </div>

      {/* Recent Sales Table */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <Receipt className="w-5 h-5 text-blue-600" />
            <span>{t("Dernières Ventes Réalisées", "Recent Sales")}</span>
          </h3>
          <span className="text-xs text-slate-500">{sales.length} {t("ventes enregistrées", "sales recorded")}</span>
        </div>

        {sales.length === 0 ? (
          <div className="text-center py-8 text-slate-400">
            <ShoppingCart className="w-10 h-10 stroke-1 mx-auto mb-2 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">{t("Aucune vente enregistrée pour l'instant", "No sales recorded yet")}</p>
            <p className="text-xs text-slate-400 mt-0.5">{t("Accédez à la caisse pour réaliser votre première vente", "Go to the POS register to make your first sale")}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 uppercase tracking-wider text-[10px]">
                  <th className="pb-2 font-semibold">{t("N° Reçu", "Receipt #")}</th>
                  <th className="pb-2 font-semibold">{t("Date & Heure", "Date & Time")}</th>
                  <th className="pb-2 font-semibold">{t("Mode de Paiement", "Payment Method")}</th>
                  <th className="pb-2 font-semibold text-right">{t("Total", "Total")}</th>
                  <th className="pb-2 font-semibold text-right">{t("Payé", "Paid")}</th>
                  <th className="pb-2 font-semibold text-right">{t("Dette", "Debt")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.slice(0, 10).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 font-mono font-bold text-slate-800">
                      {s.receiptNumber || s.id.slice(0, 8)}
                    </td>
                    <td className="py-3 text-slate-500">
                      {new Date(s.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR")} {t("à", "at")}{" "}
                      {new Date(s.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", { hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 font-bold text-[10px]">
                        {s.paymentMethod}
                      </span>
                    </td>
                    <td className="py-3 font-bold text-slate-900 text-right">
                      {formatMoney(s.totalAmount)}
                    </td>
                    <td className="py-3 text-blue-600 font-semibold text-right">
                      {formatMoney(s.amountPaid)}
                    </td>
                    <td className="py-3 text-right">
                      {s.debtAmount > 0 ? (
                        <span className="font-bold text-rose-600">
                          {formatMoney(s.debtAmount)}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* UPGRADE PROMPT MODAL */}
      <UpgradePromptModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        title={t("Calcul Automatique des Marges & Bénéfices", "Automatic Margin & Profit Calculation")}
        description={t("Le calcul en temps réel de votre bénéfice net et des marges réalisées sur chaque article est réservé au forfait Commerçant Pro.", "Real-time calculation of your net profit and margins per product is reserved for the Pro Merchant plan.")}
        targetPlan="PRO"
        features={[
          t("Calcul automatique de la marge brute et nette", "Automatic gross and net margin calculation"),
          t("Suivi des bénéfices réalisés par jour, semaine et mois", "Track profits by day, week, and month"),
          t("Supervision gérant sur smartphone à distance", "Remote manager monitoring on smartphone"),
          t("Ventes et caisse illimitées", "Unlimited sales and POS registers"),
        ]}
      />

      {/* EXPORT REPORT MODAL */}
      <ExportReportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />

      {/* CUSTOM ADJUSTED REPORT MODAL (OWNER ONLY) */}
      <CustomAdjustedReportModal
        isOpen={isCustomAdjustedModalOpen}
        onClose={() => setIsCustomAdjustedModalOpen(false)}
      />
    </div>
  );
}
