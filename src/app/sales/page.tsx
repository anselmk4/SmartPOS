"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db, DEFAULT_STORE_ID } from "@/lib/db/dexie-db";
import { useAuth } from "@/lib/auth/auth-context";
import { useSync } from "@/lib/sync/sync-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { PinLockScreen } from "@/components/auth/pin-lock-screen";
import { printIsolatedDocument } from "@/lib/native/print-service";
import type { Sale, SaleItem, Customer, HeldOrder } from "@/lib/shared/types";
import { PaginationControl } from "@/components/shared/pagination-control";
import {
  Receipt,
  Search,
  Calendar,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Printer,
  FileText,
  MessageCircle,
  Eye,
  X,
  Layers,
  Banknote,
  Smartphone,
  BookOpen,
  ArrowUpDown,
  Download,
  Utensils,
  ChevronDown,
  ShoppingBag,
  Lock,
  RotateCcw,
  Play,
  Trash2,
  Edit3,
} from "lucide-react";

export default function SalesHistoryPage() {
  const { user, tenant, store, stores, isAuthenticated, isLoading, isCashier, isWaiter } = useAuth();
  const { formatMoney, currency } = useSync();
  const { t, isEn } = useLanguage();

  const currentStoreId = store?.id || DEFAULT_STORE_ID;
  const currentTenantId = tenant?.id;

  // 1. Data queries
  const sales =
    useLiveQuery(async () => {
      if (!currentStoreId && !currentTenantId) return [];
      return await db.sales
        .filter((s) => (Boolean(currentStoreId) && s.storeId === currentStoreId) || (Boolean(currentTenantId) && s.tenantId === currentTenantId))
        .reverse()
        .sortBy("createdAt");
    }, [currentStoreId, currentTenantId]) || [];

  const heldOrders =
    useLiveQuery(async () => {
      if (!currentStoreId) return [];
      return await db.heldOrders
        .filter((h) => h.storeId === currentStoreId)
        .reverse()
        .sortBy("createdAt");
    }, [currentStoreId]) || [];

  const saleItems =
    useLiveQuery(async () => {
      return await db.saleItems.toArray();
    }, []) || [];

  const products =
    useLiveQuery(async () => {
      if (!currentStoreId && !currentTenantId) return [];
      return await db.products
        .filter((p) => (!!currentStoreId && p.storeId === currentStoreId) || (!!currentTenantId && p.tenantId === currentTenantId))
        .toArray();
    }, [currentStoreId, currentTenantId]) || [];

  const customers =
    useLiveQuery(async () => {
      if (!currentStoreId && !currentTenantId) return [];
      return await db.customers
        .filter((c) => (Boolean(currentStoreId) && c.storeId === currentStoreId) || (Boolean(currentTenantId) && c.tenantId === currentTenantId))
        .toArray();
    }, [currentStoreId, currentTenantId]) || [];

  // Build product ID -> Name lookup map
  const productsMap = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => {
      if (p.id && p.name) map.set(p.id, p.name);
    });
    return map;
  }, [products]);

  const getProductName = (it: SaleItem) => {
    if (it.productName && it.productName !== "Article" && it.productName !== "Produit synchronisé") {
      return it.productName;
    }
    if (it.productId && productsMap.has(it.productId)) {
      return productsMap.get(it.productId)!;
    }
    return it.productName || "Article";
  };

  // Auto-backfill missing productNames in Dexie saleItems
  React.useEffect(() => {
    if (products.length === 0 || saleItems.length === 0) return;
    (async () => {
      for (const item of saleItems) {
        if ((!item.productName || item.productName === "Article" || item.productName === "Produit synchronisé") && item.productId) {
          const foundProd = productsMap.get(item.productId);
          if (foundProd) {
            await db.saleItems.update(item.id, { productName: foundProd }).catch(() => {});
          }
        }
      }
    })();
  }, [products.length, saleItems.length, productsMap]);

  // Filter States
  const [timeFilter, setTimeFilter] = useState<"TODAY" | "WEEK" | "MONTH" | "YEAR" | "ALL">("TODAY");
  const [customDate, setCustomDate] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PAID" | "PARTIAL" | "UNPAID" | "PENDING">("ALL");
  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Pagination State (25, 50, 100, 200)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Modal State for Sale Details
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [selectedHeldOrder, setSelectedHeldOrder] = useState<HeldOrder | null>(null);

  // Today dates strings
  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];
  const currentMonthStr = todayStr.slice(0, 7);
  const currentYearStr = todayStr.slice(0, 4);

  // Filtered Held Orders (Pending Bills)
  const filteredHeldOrders = useMemo(() => {
    return heldOrders.filter((order) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchLabel = order.label?.toLowerCase().includes(q);
        const matchCust = order.customerName?.toLowerCase().includes(q);
        const matchNotes = order.notes?.toLowerCase().includes(q);
        const matchServer = order.serverName?.toLowerCase().includes(q);
        if (!matchLabel && !matchCust && !matchNotes && !matchServer) return false;
      }
      return true;
    });
  }, [heldOrders, searchQuery]);

  // Filtered Sales Calculation
  const filteredSales = useMemo(() => {
    if (statusFilter === "PENDING") return [];

    return sales.filter((sale) => {
      const saleDate = sale.createdAt.split("T")[0];

      // 1. Time Filter
      if (timeFilter === "TODAY") {
        if (customDate) {
          if (saleDate !== customDate) return false;
        } else {
          if (saleDate !== todayStr) return false;
        }
      } else if (timeFilter === "WEEK") {
        const saleDateObj = new Date(sale.createdAt);
        const diffDays = (today.getTime() - saleDateObj.getTime()) / (1000 * 3600 * 24);
        if (diffDays > 7 || diffDays < 0) return false;
      } else if (timeFilter === "MONTH") {
        if (!saleDate.startsWith(currentMonthStr)) return false;
      } else if (timeFilter === "YEAR") {
        if (!saleDate.startsWith(currentYearStr)) return false;
      }

      // 2. Payment Status Filter
      if (statusFilter === "PAID") {
        if (sale.debtAmount > 0) return false;
      } else if (statusFilter === "PARTIAL") {
        if (sale.amountPaid <= 0 || sale.debtAmount <= 0) return false;
      } else if (statusFilter === "UNPAID") {
        if (sale.amountPaid > 0) return false;
      }

      // 3. Payment Method Filter
      if (methodFilter !== "ALL") {
        if (methodFilter === "SPLIT") {
          if (!sale.paymentSplits || sale.paymentSplits.length === 0) return false;
        } else {
          if (sale.paymentMethod !== methodFilter) return false;
        }
      }

      // 4. Search Query (Receipt Number, Customer, Table)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const cust = customers.find((c) => c.id === sale.customerId);
        const matchReceipt = sale.receiptNumber?.toLowerCase().includes(q);
        const matchCust = cust?.name?.toLowerCase().includes(q);
        const matchTable = sale.tableOrLabel?.toLowerCase().includes(q);
        const matchNotes = sale.notes?.toLowerCase().includes(q);
        if (!matchReceipt && !matchCust && !matchTable && !matchNotes) return false;
      }

      return true;
    });
  }, [
    sales,
    timeFilter,
    customDate,
    statusFilter,
    methodFilter,
    searchQuery,
    customers,
    today,
    todayStr,
    currentMonthStr,
    currentYearStr,
  ]);

  const totalHeldAmount = useMemo(() => {
    return heldOrders.reduce((sum, h) => sum + h.totalAmount, 0);
  }, [heldOrders]);

  // Financial KPIs on filtered data
  const totalVolume = useMemo(() => {
    return filteredSales.reduce((sum, s) => sum + s.totalAmount, 0);
  }, [filteredSales]);

  const totalCollected = useMemo(() => {
    return filteredSales.reduce((sum, s) => sum + s.amountPaid, 0);
  }, [filteredSales]);

  const totalDebts = useMemo(() => {
    return filteredSales.reduce((sum, s) => sum + s.debtAmount, 0);
  }, [filteredSales]);

  const averageBasket = useMemo(() => {
    if (filteredSales.length === 0) return 0;
    return totalVolume / filteredSales.length;
  }, [filteredSales, totalVolume]);

  // Reset to page 1 whenever filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [timeFilter, customDate, statusFilter, methodFilter, searchQuery]);

  // Paginated Sales slice
  const paginatedSales = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredSales.slice(start, start + pageSize);
  }, [filteredSales, currentPage, pageSize]);

  // Selected Sale Details
  const selectedSaleItems = useMemo(() => {
    if (!selectedSale) return [];
    return saleItems.filter((it) => it.saleId === selectedSale.id);
  }, [selectedSale, saleItems]);

  const selectedSaleCustomer = useMemo(() => {
    if (!selectedSale?.customerId) return null;
    return customers.find((c) => c.id === selectedSale.customerId);
  }, [selectedSale, customers]);

  // Print helper for historic POS ticket (80mm)
  const handlePrintHistoricSale = async (sale: Sale, items: SaleItem[]) => {
    const storeName = store?.name || tenant?.name || "Kuettu Global POS";
    const storeLogo = store?.logoUrl || tenant?.logoUrl;
    const cust = customers.find((c) => c.id === sale.customerId);
    const dateStr = new Date(sale.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR");
    const timeStr = new Date(sale.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const itemsHtml = items
      .map(
        (it) => `
      <tr>
        <td><b>${getProductName(it)}</b><br/><span style="font-size: 9px; color: #444;">${it.quantity} x ${formatMoney(it.unitPrice)}</span></td>
        <td class="text-right font-black" style="vertical-align: middle;">${formatMoney(it.quantity * it.unitPrice)}</td>
      </tr>`
      )
      .join("");

    const splitsHtml =
      sale.paymentSplits && sale.paymentSplits.length > 0
        ? `<div class="divider"></div>
           <div style="font-size: 10px; color: #333;">
             <b>${t("Détail des règlements :", "Payment breakdown:")}</b>
             ${sale.paymentSplits.map((s) => `<div class="flex justify-between"><span>• ${s.method} :</span><span>${formatMoney(s.amount)}</span></div>`).join("")}
           </div>`
        : "";

    const bodyHtml = `
      <div class="text-center">
        ${storeLogo ? `
        <div style="margin-bottom: 6px;">
          <img src="${storeLogo}" alt="${storeName}" style="max-height: 50px; max-width: 140px; margin: 0 auto 4px auto; display: block; object-fit: contain;" />
        </div>` : ""}
        <div class="font-black text-base uppercase" style="font-size: 16px; letter-spacing: 0.5px;">${storeName}</div>
        ${store?.address ? `<p class="text-xs" style="margin: 2px 0; color: #333;">${store.address}</p>` : ""}
        ${store?.phone ? `<p class="text-xs" style="margin: 2px 0; color: #333;">${t("Tél :", "Tel:")} ${store.phone}</p>` : ""}
        ${tenant?.email ? `<p style="font-size: 9px; color: #666; margin: 1px 0;">Email : ${tenant.email}</p>` : ""}
        <div class="divider"></div>
        <div class="badge uppercase" style="font-weight: 800; font-size: 10px; padding: 2px 6px; border: 1px solid #000; display: inline-block; margin-top: 4px;">
          ${t("*** DUPLICATA TICKET DE CAISSE ***", "*** DUPLICATE SALES RECEIPT ***")}
        </div>
      </div>

      <div class="divider"></div>
      <div style="font-size: 10px; line-height: 1.35;">
        <div class="flex justify-between"><span>${t("Facture N° :", "Receipt #:")}</span><b>${sale.receiptNumber}</b></div>
        <div class="flex justify-between"><span>${t("Date :", "Date:")}</span><span>${dateStr} ${t("à", "at")} ${timeStr}</span></div>
        ${sale.tableOrLabel ? `<div class="flex justify-between font-bold"><span>${t("Table / Emplacement :", "Table / Location:")}</span><span>${sale.tableOrLabel}</span></div>` : ""}
        ${cust ? `<div class="flex justify-between"><span>${t("Client :", "Customer:")}</span><b>${cust.name} ${cust.phone ? `(${cust.phone})` : ""}</b></div>` : ""}
        <div class="flex justify-between font-bold" style="color: #047857; margin-top: 2px;"><span>${t("Statut :", "Status:")}</span><span>${t("ACQUITTÉ (DUPLICATA)", "PAID (DUPLICATE)")}</span></div>
      </div>

      <div class="divider"></div>
      <table>
        <thead>
          <tr>
            <th>${t("Article", "Item")}</th>
            <th class="text-right">${t("Total", "Total")}</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div class="divider"></div>
      <div style="font-size: 11px;">
        ${sale.subtotalAmount && sale.subtotalAmount !== sale.totalAmount ? `<div class="flex justify-between"><span>${t("Sous-total Brut :", "Gross Subtotal:")}</span><span>${formatMoney(sale.subtotalAmount)}</span></div>` : ""}
        ${sale.discountAmount && sale.discountAmount > 0 ? `<div class="flex justify-between font-bold"><span>${t("Remise déduite :", "Discount deducted:")}</span><span>-${formatMoney(sale.discountAmount)}</span></div>` : ""}
        <div class="divider"></div>
        <div class="flex justify-between font-black text-sm" style="font-size: 14px;"><span>${t("TOTAL NET :", "NET TOTAL:")}</span><span>${formatMoney(sale.totalAmount)}</span></div>
        <div class="flex justify-between font-bold" style="margin-top: 2px;"><span>${t("Montant Payé", "Amount Paid")} (${sale.paymentMethod}) :</span><span>${formatMoney(sale.amountPaid)}</span></div>
        ${sale.debtAmount > 0 ? `<div class="flex justify-between font-bold" style="color: #b91c1c; margin-top: 2px;"><span>${t("Reste Dû (Dette) :", "Balance Due (Debt):")}</span><span>${formatMoney(sale.debtAmount)}</span></div>` : ""}
      </div>

      ${splitsHtml}

      <div class="divider"></div>
      <div class="text-center" style="margin-top: 6px;">
        <img src="https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=https%3A%2F%2Fglobalpos.app" alt="QR Code Kuettu Global POS" style="width: 55px; height: 55px; margin: 0 auto 3px auto; display: block;" />
        <p style="font-size: 8px; color: #555; margin: 0;">${t("Vérification :", "Verification:")} https://globalpos.app</p>
        <p style="font-size: 9px; font-weight: bold; margin-top: 3px;">${t("Merci pour votre confiance !", "Thank you for your trust!")}</p>
      </div>
    `;

    await printIsolatedDocument({
      title: `Ticket_${sale.receiptNumber}`,
      width: "80mm",
      bodyHtml,
    });
  };

  // Print A4 Pro PDF Invoice
  const handlePrintA4Invoice = async (sale: Sale, items: SaleItem[]) => {
    const storeName = store?.name || tenant?.name || "Kuettu Global POS";
    const storeLogo = store?.logoUrl || tenant?.logoUrl;
    const cust = customers.find((c) => c.id === sale.customerId);
    const dateStr = new Date(sale.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
    const timeStr = new Date(sale.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const itemsRows = items
      .map(
        (it, idx) => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px 8px; text-align: center; color: #64748b;">${idx + 1}</td>
        <td style="padding: 10px 8px;">
          <b style="color: #0f172a;">${getProductName(it)}</b>
        </td>
        <td style="padding: 10px 8px; text-align: center;">${it.quantity}</td>
        <td style="padding: 10px 8px; text-align: right;">${formatMoney(it.unitPrice)}</td>
        <td style="padding: 10px 8px; text-align: right; font-weight: bold; color: #0f172a;">${formatMoney(it.quantity * it.unitPrice)}</td>
      </tr>`
      )
      .join("");

    const bodyHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; max-width: 800px; margin: 0 auto; padding: 20px;">
        <!-- Header -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px;">
          <div>
            ${storeLogo ? `<img src="${storeLogo}" alt="${storeName}" style="max-height: 55px; max-width: 180px; object-fit: contain; margin-bottom: 8px;" />` : ""}
            <h1 style="font-size: 22px; font-weight: 900; margin: 0; text-transform: uppercase; color: #1e3a8a;">${storeName}</h1>
            ${store?.address ? `<p style="margin: 3px 0; font-size: 11px; color: #475569;">📍 ${store.address}</p>` : ""}
            ${store?.phone ? `<p style="margin: 3px 0; font-size: 11px; color: #475569;">📞 ${t("Tél :", "Tel:")} ${store.phone}</p>` : ""}
            ${tenant?.email ? `<p style="margin: 3px 0; font-size: 11px; color: #475569;">✉️ Email : ${tenant.email}</p>` : ""}
          </div>
          <div style="text-align: right;">
            <div style="background: #eff6ff; color: #1d4ed8; padding: 6px 14px; border-radius: 8px; font-weight: 900; font-size: 14px; display: inline-block; margin-bottom: 6px; border: 1px solid #bfdbfe;">
              ${t("FACTURE N°", "INVOICE #")} ${sale.receiptNumber}
            </div>
            <p style="margin: 2px 0; font-size: 11px; color: #64748b;">${t("Date d'émission :", "Issue Date:")} <b>${dateStr} ${t("à", "at")} ${timeStr}</b></p>
            <p style="margin: 2px 0; font-size: 11px; color: #64748b;">${t("Statut :", "Status:")} <b style="color: ${sale.debtAmount > 0 ? '#b91c1c' : '#15803d'};">${sale.debtAmount > 0 ? t("PARTIELLEMENT PAYÉE (DETTE)", "PARTIALLY PAID (DEBT)") : t("RÉGLÉE / ACQUITTÉE", "PAID / SETTLED")}</b></p>
            ${sale.tableOrLabel ? `<p style="margin: 2px 0; font-size: 11px; color: #b45309;">${t("Emplacement / Ref :", "Location / Ref:")} <b>${sale.tableOrLabel}</b></p>` : ""}
          </div>
        </div>

        <!-- Client & Facturation Info Box -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 20px;">
          <div>
            <span style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px;">${t("Facturé à :", "Billed to:")}</span>
            <div style="font-size: 14px; font-weight: bold; color: #0f172a; margin-top: 4px;">${cust?.name || t("Client Comptant (Passager)", "Walk-in Cash Customer")}</div>
            ${cust?.phone ? `<div style="font-size: 11px; color: #475569; margin-top: 2px;">${t("Tél :", "Tel:")} ${cust.phone}</div>` : ""}
            ${cust?.address ? `<div style="font-size: 11px; color: #475569; margin-top: 2px;">${t("Adresse :", "Address:")} ${cust.address}</div>` : ""}
          </div>
          <div>
            <span style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px;">${t("Modalités & Caisse :", "Terms & Register:")}</span>
            <div style="font-size: 11px; color: #334155; margin-top: 4px;">${t("Mode de règlement :", "Payment method:")} <b>${sale.paymentMethod}</b></div>
            <div style="font-size: 11px; color: #334155; margin-top: 2px;">${t("Vendeur / Caissier :", "Seller / Cashier:")} <b>${user?.name || t("Caisse Principale", "Main Register")}</b></div>
            ${sale.notes ? `<div style="font-size: 10px; color: #64748b; margin-top: 2px;">${t("Note :", "Note:")} ${sale.notes}</div>` : ""}
          </div>
        </div>

        <!-- Articles Table -->
        <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px;">
          <thead>
            <tr style="background: #1e3a8a; color: #ffffff; text-align: left;">
              <th style="padding: 10px 8px; width: 40px; text-align: center; border-top-left-radius: 6px;">#</th>
              <th style="padding: 10px 8px;">${t("Désignation de l'article", "Item Description")}</th>
              <th style="padding: 10px 8px; width: 80px; text-align: center;">${t("Qté", "Qty")}</th>
              <th style="padding: 10px 8px; width: 110px; text-align: right;">${t("Prix Unitaire", "Unit Price")}</th>
              <th style="padding: 10px 8px; width: 120px; text-align: right; border-top-right-radius: 6px;">${t("Montant Total", "Total Amount")}</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
          </tbody>
        </table>

        <!-- Totals & Payment Summary -->
        <div style="display: flex; justify-content: flex-end; margin-bottom: 30px;">
          <div style="width: 300px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; font-size: 12px;">
            ${sale.subtotalAmount && sale.subtotalAmount !== sale.totalAmount ? `
              <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #475569;">
                <span>${t("Sous-total Brut :", "Gross Subtotal:")}</span>
                <span>${formatMoney(sale.subtotalAmount)}</span>
              </div>` : ""}
            ${sale.discountAmount && sale.discountAmount > 0 ? `
              <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #15803d; font-weight: bold;">
                <span>${t("Remise déduite :", "Discount deducted:")}</span>
                <span>-${formatMoney(sale.discountAmount)}</span>
              </div>` : ""}
            <div style="display: flex; justify-content: space-between; margin-top: 6px; padding-top: 6px; border-top: 2px solid #cbd5e1; font-size: 15px; font-weight: 900; color: #1e3a8a;">
              <span>${t("TOTAL NET :", "NET TOTAL:")}</span>
              <span>${formatMoney(sale.totalAmount)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-top: 6px; font-weight: bold; color: #047857;">
              <span>${t("Montant Payé", "Amount Paid")} (${sale.paymentMethod}) :</span>
              <span>${formatMoney(sale.amountPaid)}</span>
            </div>
            ${sale.debtAmount > 0 ? `
              <div style="display: flex; justify-content: space-between; margin-top: 6px; padding-top: 4px; border-top: 1px solid #fecdd3; font-weight: 900; color: #b91c1c;">
                <span>${t("Reste en Dette :", "Balance Due (Debt):")}</span>
                <span>${formatMoney(sale.debtAmount)}</span>
              </div>` : ""}
          </div>
        </div>

        <!-- Signatures & Official Validation Stamp -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-bottom: 30px; padding-top: 20px; border-top: 1px dashed #cbd5e1;">
          <div style="text-align: center; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; height: 100px; display: flex; flex-direction: column; justify-content: space-between;">
            <span style="font-size: 11px; font-weight: bold; color: #64748b;">${t("Signature & Cachet Client", "Customer Signature & Stamp")}</span>
            <div style="border-bottom: 1px dashed #cbd5e1; width: 60%; margin: 0 auto;"></div>
          </div>
          <div style="text-align: center; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; height: 100px; display: flex; flex-direction: column; justify-content: space-between;">
            <span style="font-size: 11px; font-weight: bold; color: #64748b;">${t("Signature & Cachet Caisse / Direction", "Cashier / Management Signature & Stamp")}</span>
            <div style="border-bottom: 1px dashed #cbd5e1; width: 60%; margin: 0 auto;"></div>
          </div>
        </div>

        <!-- Footer with QR Code & Platform Verification -->
        <div style="border-top: 2px solid #e2e8f0; padding-top: 12px; display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #64748b;">
          <div>
            <p style="margin: 0; font-weight: bold; color: #0f172a;">${t("Facture générée numériquement par Kuettu Global POS", "Invoice digitally generated by Kuettu Global POS")}</p>
            <p style="margin: 2px 0;">${t("Vérification d'authenticité et gestion :", "Authenticity verification & management:")} <a href="https://globalpos.app" target="_blank" style="color: #2563eb; text-decoration: none;">https://globalpos.app</a></p>
            <p style="margin: 2px 0;">${t("Merci pour votre confiance !", "Thank you for your trust!")}</p>
          </div>
          <div style="text-align: center;">
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=https%3A%2F%2Fglobalpos.app" alt="QR Code Kuettu Global POS" style="width: 60px; height: 60px; display: block; margin: 0 auto 2px auto;" />
            <span style="font-size: 8px; color: #94a3b8;">${t("Scanner pour vérifier", "Scan to verify")}</span>
          </div>
        </div>
      </div>
    `;

    await printIsolatedDocument({
      title: `Facture_A4_${sale.receiptNumber}`,
      width: "a4",
      bodyHtml,
    });
  };

  // WhatsApp helper
  const getWhatsAppShareUrl = (sale: Sale, items: SaleItem[], cust?: Customer | null) => {
    const storeName = store?.name || tenant?.name || "Kuettu Global POS";
    let text = `🧾 *${storeName.toUpperCase()} - ${t("FACTURE N°", "INVOICE #")} ${sale.receiptNumber}*\n`;
    text += `📅 ${t("Date :", "Date:")} ${new Date(sale.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR")} ${t("à", "at")} ${new Date(sale.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", { hour: "2-digit", minute: "2-digit" })}\n`;
    if (sale.tableOrLabel) text += `📍 ${t("Table / Ref :", "Table / Ref:")} ${sale.tableOrLabel}\n`;
    if (cust) text += `👤 ${t("Client :", "Customer:")} ${cust.name}\n`;
    text += `--------------------------------\n`;

    items.forEach((it) => {
      text += `• ${getProductName(it)} x${it.quantity} = ${formatMoney(it.quantity * it.unitPrice)}\n`;
    });

    text += `--------------------------------\n`;
    text += `*${t("TOTAL NET :", "NET TOTAL:")} ${formatMoney(sale.totalAmount)}*\n`;
    text += `${t("Montant Payé :", "Amount Paid:")} ${formatMoney(sale.amountPaid)}\n`;
    if (sale.debtAmount > 0) {
      text += `⚠️ *${t("Reste en Dette :", "Balance Due:")} ${formatMoney(sale.debtAmount)}*\n`;
    }
    text += `\n_${t("Merci pour votre confiance !", "Thank you for your trust!")}_`;

    const phone = cust?.phone?.replace(/\D/g, "") || "";
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };

  // Print helper for proforma bill / addition
  const handlePrintHeldOrder = async (order: HeldOrder) => {
    const storeName = store?.name || tenant?.name || "Kuettu Global POS";
    const storeLogo = store?.logoUrl || tenant?.logoUrl;
    const dateStr = new Date(order.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR");
    const timeStr = new Date(order.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const itemsHtml = order.items
      .map(
        (it) => `
      <tr>
        <td><b>${it.product.name}</b><br/><span style="font-size: 9px; color: #444;">${it.quantity} x ${formatMoney(it.unitPrice)}</span></td>
        <td class="text-right font-black" style="vertical-align: middle;">${formatMoney(it.subtotal)}</td>
      </tr>`
      )
      .join("");

    const bodyHtml = `
      <div class="text-center">
        ${storeLogo ? `
        <div style="margin-bottom: 6px;">
          <img src="${storeLogo}" alt="${storeName}" style="max-height: 50px; max-width: 140px; margin: 0 auto 4px auto; display: block; object-fit: contain;" />
        </div>` : ""}
        <h2 style="font-size: 14px; font-weight: 900; margin: 0; text-transform: uppercase;">${storeName}</h2>
        <div style="display: inline-block; background: #f3e8ff; color: #6b21a8; font-weight: 900; font-size: 11px; padding: 2px 8px; border-radius: 6px; margin: 4px 0;">
          ${t("FACTURE PROFORMA / ADDITION", "PROFORMA INVOICE / BILL")}
        </div>
        <p style="font-size: 10px; color: #666; margin: 2px 0;">${t("Emplacement :", "Location:")} <b>${order.label}</b></p>
        ${order.serverName ? `<p style="font-size: 10px; color: #666; margin: 2px 0;">${t("Serveur :", "Server:")} <b>${order.serverName}</b></p>` : ""}
        <p style="font-size: 10px; color: #666; margin: 2px 0;">${t("Date :", "Date:")} ${dateStr} ${t("à", "at")} ${timeStr}</p>
      </div>

      <div class="divider"></div>

      <table>
        <thead>
          <tr>
            <th class="text-left">${t("Article", "Item")}</th>
            <th class="text-right">${t("Total", "Total")}</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div class="divider"></div>

      <div class="flex justify-between" style="font-size: 13px; font-weight: 900;">
        <span>${t("TOTAL À RÉGLER :", "TOTAL DUE:")}</span>
        <span>${formatMoney(order.totalAmount)}</span>
      </div>

      <div class="divider"></div>

      <div class="text-center" style="font-size: 9px; color: #777;">
        <p style="margin: 2px 0; font-weight: bold;">${t("*** MERCI DE VOTRE VISITE ***", "*** THANK YOU FOR YOUR VISIT ***")}</p>
        <p style="margin: 2px 0;">${t("Veuillez présenter cette facture à la caisse pour le règlement.", "Please present this bill at the register for payment.")}</p>
      </div>
    `;

    await printIsolatedDocument({
      title: `Addition_${order.label}`,
      width: "80mm",
      bodyHtml,
    });
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-slate-50">
        <div className="text-center text-slate-400">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs">{t("Chargement du journal des ventes...", "Loading sales journal...")}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <PinLockScreen title={t("Accès Réservé au Gérant", "Manager Access Only")} />;
  }

  if (isWaiter) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-slate-100">
        <div className="max-w-md w-full p-6 bg-white rounded-3xl border border-slate-200 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">{t("Accès Restreint", "Restricted Access")}</h3>
          <p className="text-xs text-slate-500">
            {t("Le journal et l'historique des ventes sont réservés aux caissiers et gérants.", "The sales journal and history are reserved for cashiers and managers.")}
          </p>
          <Link
            href="/pos"
            className="inline-block py-2.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 transition-all"
          >
            {t("Retourner à la Caisse", "Return to Register")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-4 sm:p-6 lg:p-8 bg-slate-50 space-y-6 max-w-7xl mx-auto overflow-y-auto">
      {/* 1. Header with Title & Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-600 text-xs font-bold mb-1">
            <Receipt className="w-4 h-4" />
            <span>{t("Gestion Commerciale & Supervision Gérant", "Commercial Management & Manager Supervision")}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900">
            {t("Journal & Historique des Ventes", "Sales Journal & History")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Suivi en temps réel des encaissements, dettes accordées et paiements partiels.", "Real-time tracking of collections, granted credits, and partial payments.")}
          </p>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Volume */}
        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            {t("Chiffre d'Affaires", "Revenue")} ({filteredSales.length} {t("ventes", "sales")})
          </span>
          <div className="text-lg sm:text-2xl font-black text-slate-900">
            {formatMoney(totalVolume)}
          </div>
          <div className="text-[11px] text-blue-600 font-semibold mt-1">
            {t("Panier Moyen :", "Average Basket:")} {formatMoney(averageBasket)}
          </div>
        </div>

        {/* Collected */}
        <div className="bg-emerald-50/70 p-4 rounded-3xl border border-emerald-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block mb-1">
            {t("Total Encaissé (Cash / Mobile)", "Total Collected (Cash / Mobile)")}
          </span>
          <div className="text-lg sm:text-2xl font-black text-emerald-700">
            {formatMoney(totalCollected)}
          </div>
          <div className="text-[11px] text-emerald-800 font-semibold mt-1">
            {t("Taux d'encaissement :", "Collection rate:")} {totalVolume > 0 ? Math.round((totalCollected / totalVolume) * 100) : 100}%
          </div>
        </div>

        {/* Debts */}
        <div className="bg-rose-50/70 p-4 rounded-3xl border border-rose-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800 block mb-1">
            {t("Ventes à Crédit / Dettes", "Credit Sales / Debts")}
          </span>
          <div className="text-lg sm:text-2xl font-black text-rose-700">
            {formatMoney(totalDebts)}
          </div>
          <div className="text-[11px] text-rose-800 font-semibold mt-1">
            {t("Créances à recouvrer", "Receivables to collect")}
          </div>
        </div>

        {/* Fully Paid Ratio */}
        <div className="bg-indigo-50/70 p-4 rounded-3xl border border-indigo-200/80 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 block mb-1">
            {t("Statut des Transactions", "Transaction Status")}
          </span>
          <div className="text-lg sm:text-2xl font-black text-indigo-900">
            {filteredSales.filter((s) => s.debtAmount === 0).length} / {filteredSales.length}
          </div>
          <div className="text-[11px] text-indigo-700 font-semibold mt-1">
            {t("Factures 100% Soldées", "100% Settled Invoices")}
          </div>
        </div>
      </div>

      {/* 3. Comprehensive Filter Toolbar */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
        {/* Top Filter Row: Time Period Tabs */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Time Tabs */}
          <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-2xl text-xs font-bold max-w-md">
            {[
              { id: "TODAY", label: t("Jour", "Day") },
              { id: "WEEK", label: t("Semaine", "Week") },
              { id: "MONTH", label: t("Mois", "Month") },
              { id: "YEAR", label: t("Année", "Year") },
              { id: "ALL", label: t("Tout", "All") },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setTimeFilter(tab.id as any);
                  if (tab.id !== "TODAY") setCustomDate("");
                }}
                className={`py-2 rounded-xl transition-all text-center ${
                  timeFilter === tab.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Optional Specific Date Picker (when Jour is selected) */}
          {timeFilter === "TODAY" && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">{t("Date précise :", "Specific date:")}</span>
              <input
                type="date"
                value={customDate || todayStr}
                onChange={(e) => setCustomDate(e.target.value)}
                className="p-1.5 px-3 bg-slate-50 rounded-xl text-xs font-bold border border-slate-200 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
        </div>

        {/* Second Filter Row: Payment Status & Method & Search */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={t("Rechercher reçu, client, table...", "Search receipt, customer, table...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 rounded-xl text-xs border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Status Filter Dropdown */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full p-2 bg-slate-50 rounded-xl text-xs font-bold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">📋 {t("Toutes les transactions", "All transactions")} ({filteredSales.length + (statusFilter === "ALL" ? filteredHeldOrders.length : 0)})</option>
              <option value="PENDING">🟣 {t("Factures en Attente / Additions", "Pending Invoices / Bills")} ({heldOrders.length})</option>
              <option value="PAID">🟢 {t("Totalement Payée (Soldée)", "Fully Paid (Settled)")}</option>
              <option value="PARTIAL">🟡 {t("Paiement Partiel (Acompte + Dette)", "Partial Payment (Deposit + Debt)")}</option>
              <option value="UNPAID">🔴 {t("Non Payée (100% Crédit)", "Unpaid (100% Credit)")}</option>
            </select>
          </div>

          {/* Payment Method Filter Dropdown */}
          <div>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="w-full p-2 bg-slate-50 rounded-xl text-xs font-bold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">💳 {t("Tous les modes de règlement", "All payment methods")}</option>
              <option value="CASH">💵 {t("Espèces (Cash)", "Cash")}</option>
              <option value="MPESA">📱 M-Pesa</option>
              <option value="AIRTEL_MONEY">🔴 Airtel Money</option>
              <option value="ORANGE_MONEY">🍊 Orange Money</option>
              <option value="AFRIMONEY">🟣 Afrimoney</option>
              <option value="ILLICOCASH">🏦 IlliCo Cash</option>
              <option value="EQUITY_BCDC">🏛️ Equity BCDC</option>
              <option value="PEPELE_MOBILE">📲 Pepele Mobile</option>
              <option value="CARD">💳 {t("Carte Bancaire", "Bank Card")}</option>
              <option value="CREDIT">📖 {t("Dette (Crédit)", "Debt (Credit)")}</option>
              <option value="SPLIT">🥞 {t("Multi-Paiements (Fractionné)", "Multi-Payment (Split)")}</option>
            </select>
          </div>

          {/* Quick Result Counter */}
          <div className="flex items-center justify-end text-xs text-slate-500 font-medium pr-2">
            <span>
              {isEn
                ? `${filteredSales.length} transaction${filteredSales.length > 1 ? "s" : ""} found`
                : `${filteredSales.length} transaction${filteredSales.length > 1 ? "s" : ""} trouvée${filteredSales.length > 1 ? "s" : ""}`}
            </span>
          </div>
        </div>
      </div>

      {/* 4. Sales History Table (Completed Sales & Pending Bills) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {filteredSales.length === 0 && filteredHeldOrders.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-2">
            <Receipt className="w-12 h-12 stroke-1 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700">{t("Aucune vente ou facture enregistrée pour cette sélection", "No sales or invoices recorded for this selection")}</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              {t("Modifiez la période ou les filtres de statut de paiement pour afficher les transactions.", "Change the period or payment status filters to display transactions.")}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List (Visible on mobile screens) */}
            <div className="md:hidden divide-y divide-slate-100 p-3 space-y-3">
              {/* 1. HELD ORDERS MOBILE CARDS */}
              {(statusFilter === "ALL" || statusFilter === "PENDING") &&
                filteredHeldOrders.map((order) => (
                  <div
                    key={order.id}
                    className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200/80 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping shrink-0" />
                          <span className="font-mono font-bold text-xs text-purple-800">
                            CMD-{order.id.slice(0, 6).toUpperCase()}
                          </span>
                        </div>
                        <div className="text-[10px] text-purple-600 font-mono mt-0.5">
                          {new Date(order.createdAt).toLocaleDateString("fr-FR")} à{" "}
                          {new Date(order.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </div>

                      <span className="text-[10px] font-black uppercase text-purple-800 bg-purple-100 border border-purple-300 px-2 py-0.5 rounded-full">
                        En Attente
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1 font-bold text-purple-900 bg-purple-100/80 px-2 py-0.5 rounded-lg border border-purple-200 text-[11px]">
                        <Utensils className="w-3 h-3 text-purple-600 shrink-0" />
                        <span>{order.label}</span>
                      </div>
                      <div className="font-bold text-slate-800 text-[11px]">
                        {order.customerName || "Client Comptoir"}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white border border-purple-100 flex items-center justify-between">
                      <span className="text-xs text-slate-500 font-medium">Montant Total :</span>
                      <span className="text-sm font-black text-purple-900">
                        {formatMoney(order.totalAmount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Link
                        href={`/pos?restoreHoldId=${order.id}`}
                        className="flex-1 py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs flex items-center justify-center gap-1 shadow-2xs transition-all"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Modifier</span>
                      </Link>

                      <Link
                        href={`/pos?payHoldId=${order.id}`}
                        className="flex-1 py-2 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-1 shadow-xs transition-all touch-press"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Encaisser</span>
                      </Link>

                      <button
                        onClick={() => setSelectedHeldOrder(order)}
                        className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs shadow-2xs"
                        title="Voir les articles"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

              {/* 2. COMPLETED SALES MOBILE CARDS */}
              {paginatedSales.map((sale) => {
                const cust = customers.find((c) => c.id === sale.customerId);
                const isFullyPaid = sale.debtAmount === 0;
                const isPartial = sale.amountPaid > 0 && sale.debtAmount > 0;
                const isUnpaid = sale.amountPaid === 0;

                return (
                  <div
                    key={sale.id}
                    className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-2xs space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-xs text-blue-700">
                          {sale.receiptNumber}
                        </span>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {new Date(sale.createdAt).toLocaleDateString("fr-FR")} à{" "}
                          {new Date(sale.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </div>

                      {isFullyPaid && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Payée</span>
                        </span>
                      )}
                      {isPartial && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3" />
                          <span>Partiel</span>
                        </span>
                      )}
                      {isUnpaid && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Non Payée</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <div className="font-bold text-slate-900">
                        {cust ? cust.name : "Comptant (Passager)"}
                      </div>
                      <div className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                        {sale.paymentMethod}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Net</span>
                        <span className="font-black text-slate-900 text-sm">{formatMoney(sale.totalAmount)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 uppercase font-bold block">
                          {sale.debtAmount > 0 ? "Reste Dû" : "Payé"}
                        </span>
                        <span className={`font-bold text-xs ${sale.debtAmount > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                          {sale.debtAmount > 0 ? `-${formatMoney(sale.debtAmount)}` : formatMoney(sale.amountPaid)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => setSelectedSale(sale)}
                        className="flex-1 py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Détail</span>
                      </button>

                      {cust?.phone && (
                        <a
                          href={`https://wa.me/${cust.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                            `Bonjour ${cust.name}, merci pour votre achat de ${formatMoney(sale.totalAmount)} chez ${store?.name || "nous"} (Ticket N° ${sale.receiptNumber}).`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (Hidden on mobile screens) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Date & Heure</th>
                    <th className="py-3 px-3">N° Facture / Ref</th>
                    <th className="py-3 px-3">Table / Emplacement</th>
                    <th className="py-3 px-3">Client / Serveur</th>
                    <th className="py-3 px-3">Mode Règlement</th>
                    <th className="py-3 px-3 text-right">Total Net</th>
                    <th className="py-3 px-3 text-right">Payé</th>
                    <th className="py-3 px-3 text-right">Reste Dette</th>
                    <th className="py-3 px-3 text-center">Statut</th>
                    <th className="py-3 px-4 text-center">Actions & Encaissement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {/* 1. HELD ORDERS (EN ATTENTE) */}
                  {(statusFilter === "ALL" || statusFilter === "PENDING") &&
                    filteredHeldOrders.map((order) => (
                      <tr
                        key={order.id}
                        className="bg-purple-50/40 hover:bg-purple-50/70 border-l-4 border-l-purple-500 transition-colors group"
                      >
                      {/* Date */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-purple-950">
                          {new Date(order.createdAt).toLocaleDateString("fr-FR")}
                        </div>
                        <div className="text-[10px] text-purple-500 font-mono font-bold">
                          {new Date(order.createdAt).toLocaleTimeString("fr-FR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </td>

                      {/* Reference / Proforma ID */}
                      <td className="py-3 px-3 font-mono font-bold text-purple-700 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-purple-600 animate-ping shrink-0" />
                          <span>CMD-{order.id.slice(0, 6).toUpperCase()}</span>
                        </div>
                      </td>

                      {/* Table / Label */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-bold text-purple-900 bg-purple-100/80 px-2 py-0.5 rounded-lg border border-purple-200 text-[11px]">
                          <Utensils className="w-3 h-3 text-purple-600" />
                          <span>{order.label}</span>
                        </span>
                      </td>

                      {/* Customer / Server */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div>
                          <div className="font-bold text-slate-900">{order.customerName || "Client Comptoir"}</div>
                          <div className="text-[10px] text-purple-700 font-medium">
                            {order.serverName ? `Serveur : ${order.serverName}` : `${order.items.length} article(s)`}
                          </div>
                        </div>
                      </td>

                      {/* Mode Règlement */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-lg font-bold text-[11px] inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>Addition / En cours</span>
                        </span>
                      </td>

                      {/* Total Net */}
                      <td className="py-3 px-3 text-right font-black text-purple-900 whitespace-nowrap">
                        {formatMoney(order.totalAmount)}
                      </td>

                      {/* Amount Paid (0 for held orders) */}
                      <td className="py-3 px-3 text-right font-semibold text-slate-400 whitespace-nowrap">
                        0
                      </td>

                      {/* Debt Amount */}
                      <td className="py-3 px-3 text-right text-slate-400 whitespace-nowrap">
                        -
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-purple-800 bg-purple-100 border border-purple-300 px-2.5 py-0.5 rounded-full shadow-2xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse" />
                          <span>En Attente</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {/* Modifier la facture au POS */}
                          <Link
                            href={`/pos?restoreHoldId=${order.id}`}
                            className="py-1 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[11px] flex items-center gap-1 shadow-2xs transition-all"
                            title="Reprendre la facture sur la caisse pour modifier les articles"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Modifier</span>
                          </Link>

                          {/* Encaisser directement */}
                          <Link
                            href={`/pos?payHoldId=${order.id}`}
                            className="py-1 px-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-xs transition-all touch-press"
                            title="Encaisser cette facture à la caisse"
                          >
                            <Play className="w-3 h-3" />
                            <span>Encaisser</span>
                          </Link>

                          {/* Détail */}
                          <button
                            onClick={() => setSelectedHeldOrder(order)}
                            className="p-1 px-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] shadow-2xs"
                            title="Voir les articles de l'addition"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                {/* 2. COMPLETED SALES */}
                {filteredSales.map((sale) => {
                  const cust = customers.find((c) => c.id === sale.customerId);
                  const isFullyPaid = sale.debtAmount === 0;
                  const isPartial = sale.amountPaid > 0 && sale.debtAmount > 0;
                  const isUnpaid = sale.amountPaid === 0;

                  return (
                    <tr
                      key={sale.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Date */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {new Date(sale.createdAt).toLocaleDateString("fr-FR")}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {new Date(sale.createdAt).toLocaleTimeString("fr-FR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                      </td>

                      {/* Receipt */}
                      <td className="py-3 px-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {sale.receiptNumber}
                      </td>

                      {/* Table / Ref */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {sale.tableOrLabel ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-900 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200 text-[11px]">
                            <Utensils className="w-3 h-3 text-amber-600" />
                            <span>{sale.tableOrLabel}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">-</span>
                        )}
                      </td>

                      {/* Customer */}
                      <td className="py-3 px-3 whitespace-nowrap">
                        {cust ? (
                          <div>
                            <div className="font-bold text-slate-900">{cust.name}</div>
                            {cust.phone && (
                              <div className="text-[10px] text-slate-400">{cust.phone}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Comptant (Passager)</span>
                        )}
                      </td>

                      {/* Payment Method */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {sale.paymentSplits && sale.paymentSplits.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-200">
                            <Layers className="w-3 h-3" />
                            <span>Mixte ({sale.paymentSplits.length})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200">
                            {sale.paymentMethod === "CASH" && "💵 Espèces"}
                            {sale.paymentMethod === "MPESA" && "📱 Vodacom M-Pesa"}
                            {sale.paymentMethod === "AIRTEL_MONEY" && "📱 Airtel Money"}
                            {sale.paymentMethod === "ORANGE_MONEY" && "📱 Orange Money"}
                            {sale.paymentMethod === "AFRIMONEY" && "📱 AfriMoney"}
                            {sale.paymentMethod === "ILLICOCASH" && "📱 IllicoCash (Rawbank)"}
                            {sale.paymentMethod === "EQUITY_BCDC" && "🏦 Equity BCDC"}
                            {sale.paymentMethod === "PEPELE_MOBILE" && "📱 Pepele Mobile (Trust)"}
                            {sale.paymentMethod === "WAVE" && "🌊 Wave"}
                            {sale.paymentMethod === "MTN_MOMO" && "🟡 MTN MoMo"}
                            {sale.paymentMethod === "MOOV_MONEY" && "🔵 Moov Money"}
                            {sale.paymentMethod === "CARD" && "💳 Carte Bancaire"}
                            {sale.paymentMethod === "CREDIT" && "📕 Dette / Crédit"}
                            {sale.paymentMethod === "MIXED" && "🔀 Paiement Mixte"}
                            {!sale.paymentMethod && "💵 Espèces"}
                          </span>
                        )}
                      </td>

                      {/* Total Net */}
                      <td className="py-3 px-4 text-right font-black text-slate-900 whitespace-nowrap">
                        {formatMoney(sale.totalAmount)}
                      </td>

                      {/* Amount Paid */}
                      <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                        {formatMoney(sale.amountPaid)}
                      </td>

                      {/* Debt Amount */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {sale.debtAmount > 0 ? (
                          <span className="font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md border border-rose-200">
                            {formatMoney(sale.debtAmount)}
                          </span>
                        ) : (
                          <span className="text-slate-300 font-medium">-</span>
                        )}
                      </td>

                      {/* Status Badge */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {isFullyPaid && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full shadow-2xs">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Soldée</span>
                          </span>
                        )}
                        {isPartial && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full shadow-2xs">
                            <Clock className="w-3 h-3" />
                            <span>Acompte</span>
                          </span>
                        )}
                        {isUnpaid && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full shadow-2xs">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Non Payée</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          onClick={() => setSelectedSale(sale)}
                          className="p-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-xs font-bold flex items-center gap-1 mx-auto transition-all shadow-2xs"
                          title="Voir le détail de la facture"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Détail</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {filteredSales.length > 0 && (
            <div className="p-3 border-t border-slate-100">
              <PaginationControl
                currentPage={currentPage}
                pageSize={pageSize}
                totalItems={filteredSales.length}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                pageSizeOptions={[25, 50, 100, 200]}
              />
            </div>
          )}
        </>
      )}
    </div>

      {/* 5. SALE DETAIL MODAL */}
      {selectedSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in zoom-in-95">
          <div className="bg-white w-full max-w-md max-h-[90vh] rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-100 flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    Facture N° {selectedSale.receiptNumber}
                  </h3>
                  <div className="text-[11px] text-slate-500">
                    {new Date(selectedSale.createdAt).toLocaleDateString("fr-FR")} à{" "}
                    {new Date(selectedSale.createdAt).toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedSale(null)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Scrollable Receipt Body */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
              {/* Table / Customer Info */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-1">
                {selectedSale.tableOrLabel && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Emplacement :</span>
                    <b className="text-amber-800">📍 {selectedSale.tableOrLabel}</b>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Client :</span>
                  <b>{selectedSaleCustomer ? selectedSaleCustomer.name : "Comptant (Passager)"}</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Mode Règlement :</span>
                  <b className="text-blue-700">{selectedSale.paymentMethod}</b>
                </div>
              </div>

              {/* Items List */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-1.5 font-mono text-[11px]">
                <div className="font-bold text-slate-400 uppercase text-[10px] pb-1 border-b border-slate-200">
                  Articles ({selectedSaleItems.length})
                </div>
                {selectedSaleItems.map((it) => (
                  <div key={it.id} className="flex justify-between items-start text-slate-800">
                    <div className="flex-1 pr-2">
                      <div className="font-bold truncate">{getProductName(it)}</div>
                      <div className="text-[10px] text-slate-500">
                        {it.quantity} × {formatMoney(it.unitPrice)}
                      </div>
                    </div>
                    <div className="font-black text-slate-900">
                      {formatMoney(it.quantity * it.unitPrice)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Financial Totals */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-1 font-mono">
                {selectedSale.subtotalAmount && selectedSale.subtotalAmount !== selectedSale.totalAmount && (
                  <div className="flex justify-between text-slate-500 text-[11px]">
                    <span>Sous-total Brut :</span>
                    <span>{formatMoney(selectedSale.subtotalAmount)}</span>
                  </div>
                )}

                {selectedSale.discountAmount && selectedSale.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold text-[11px]">
                    <span>Remise déduite :</span>
                    <span>- {formatMoney(selectedSale.discountAmount)}</span>
                  </div>
                )}

                <div className="flex justify-between font-black text-slate-900 pt-1 border-t border-slate-200 text-sm">
                  <span>TOTAL NET :</span>
                  <span className="text-blue-700">{formatMoney(selectedSale.totalAmount)}</span>
                </div>

                <div className="flex justify-between text-slate-700 text-xs font-bold">
                  <span>Montant Payé :</span>
                  <span>{formatMoney(selectedSale.amountPaid)}</span>
                </div>

                {selectedSale.debtAmount > 0 && (
                  <div className="flex justify-between font-black text-rose-600 text-xs pt-1 border-t border-rose-200">
                    <span>Reste en Dette :</span>
                    <span>{formatMoney(selectedSale.debtAmount)}</span>
                  </div>
                )}
              </div>

              {/* Splits details */}
              {selectedSale.paymentSplits && selectedSale.paymentSplits.length > 0 && (
                <div className="bg-indigo-50/70 p-3 rounded-2xl border border-indigo-200 text-[11px] space-y-1">
                  <span className="font-bold text-indigo-900 block mb-0.5">Détail des règlements fractionnés :</span>
                  {selectedSale.paymentSplits.map((s, idx) => (
                    <div key={idx} className="flex justify-between text-indigo-800">
                      <span>• {s.method} :</span>
                      <span className="font-bold">{formatMoney(s.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-3 space-y-2 border-t border-slate-100 mt-2">
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => handlePrintHistoricSale(selectedSale, selectedSaleItems)}
                  className="py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex flex-col sm:flex-row items-center justify-center gap-1 shadow-md shadow-slate-900/20 text-center"
                  title="Imprimer ticket de caisse thermique (80mm)"
                >
                  <Printer className="w-3.5 h-3.5 shrink-0" />
                  <span>Ticket POS</span>
                </button>

                <button
                  onClick={() => handlePrintA4Invoice(selectedSale, selectedSaleItems)}
                  className="py-2.5 px-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex flex-col sm:flex-row items-center justify-center gap-1 shadow-md shadow-blue-600/20 text-center"
                  title="Générer et imprimer facture format A4 / PDF"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>Facture A4</span>
                </button>

                <a
                  href={getWhatsAppShareUrl(selectedSale, selectedSaleItems, selectedSaleCustomer)}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex flex-col sm:flex-row items-center justify-center gap-1 shadow-md shadow-emerald-600/20 text-center"
                  title="Partager le reçu par WhatsApp"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              </div>

              <button
                onClick={() => setSelectedSale(null)}
                className="w-full py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. HELD ORDER (PENDING BILL) DETAIL MODAL */}
      {selectedHeldOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in zoom-in-95">
          <div className="bg-white w-full max-w-md max-h-[90vh] rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-100 flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-purple-100 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Utensils className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    Facture / Addition : {selectedHeldOrder.label}
                  </h3>
                  <div className="text-[11px] text-purple-600 font-medium">
                    Statut : En Attente de Règlement
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedHeldOrder(null)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1 text-xs">
              {/* Order metadata */}
              <div className="bg-purple-50/50 p-3 rounded-2xl border border-purple-100 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Emplacement :</span>
                  <b className="text-purple-900">{selectedHeldOrder.label}</b>
                </div>
                {selectedHeldOrder.customerName && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Client :</span>
                    <b>{selectedHeldOrder.customerName}</b>
                  </div>
                )}
                {selectedHeldOrder.serverName && (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Serveur ayant pris la commande :</span>
                    <b className="text-blue-700">{selectedHeldOrder.serverName}</b>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500">Date de prise :</span>
                  <span>{new Date(selectedHeldOrder.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                {selectedHeldOrder.notes && (
                  <div className="text-[11px] text-slate-600 pt-1 border-t border-purple-100">
                    <b>Note :</b> {selectedHeldOrder.notes}
                  </div>
                )}
              </div>

              {/* Items List */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-1.5 font-mono text-[11px]">
                <div className="font-bold text-slate-400 uppercase text-[10px] pb-1 border-b border-slate-200">
                  Articles au Panier ({selectedHeldOrder.items.length})
                </div>
                {selectedHeldOrder.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between items-start text-slate-800">
                    <div className="flex-1 pr-2">
                      <div className="font-bold truncate">{it.product.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {it.quantity} × {formatMoney(it.unitPrice)}
                      </div>
                    </div>
                    <div className="font-black text-slate-900">
                      {formatMoney(it.subtotal)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="bg-purple-50/70 p-3 rounded-2xl border border-purple-200 space-y-1 font-mono">
                {selectedHeldOrder.discountValue && selectedHeldOrder.discountValue > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold text-[11px]">
                    <span>Remise configurée :</span>
                    <span>
                      {selectedHeldOrder.discountType === "PERCENT"
                        ? `-${selectedHeldOrder.discountValue}%`
                        : `-${formatMoney(selectedHeldOrder.discountValue)}`}
                    </span>
                  </div>
                )}

                <div className="flex justify-between font-black text-purple-950 pt-1 border-t border-purple-200 text-sm">
                  <span>TOTAL À ENCAISSER :</span>
                  <span className="text-purple-700">{formatMoney(selectedHeldOrder.totalAmount)}</span>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-3 space-y-2 border-t border-slate-100 mt-2">
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href={`/pos?restoreHoldId=${selectedHeldOrder.id}`}
                  className="py-2.5 px-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs text-center"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Modifier Facture</span>
                </Link>

                <Link
                  href={`/pos?payHoldId=${selectedHeldOrder.id}`}
                  className="py-2.5 px-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-purple-600/20 text-center"
                >
                  <Play className="w-4 h-4" />
                  <span>Encaisser Caisse</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handlePrintHeldOrder(selectedHeldOrder)}
                  className="py-2 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimer Addition</span>
                </button>

                <button
                  onClick={async () => {
                    if (confirm("Supprimer définitivement cette facture en attente ?")) {
                      await db.heldOrders.delete(selectedHeldOrder.id);
                      setSelectedHeldOrder(null);
                    }
                  }}
                  className="py-2 px-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Annuler / Supprimer</span>
                </button>
              </div>

              <button
                onClick={() => setSelectedHeldOrder(null)}
                className="w-full py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
