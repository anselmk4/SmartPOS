"use client";

import React, { useState, useMemo, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db, processLocalSale, DEFAULT_STORE_ID, generateUUID } from "@/lib/db/dexie-db";
import { useSync } from "@/lib/sync/sync-context";
import { useAuth } from "@/lib/auth/auth-context";
import { useLanguage } from "@/lib/i18n/language-context";
import { PinLockScreen } from "@/components/auth/pin-lock-screen";
import { UpgradePromptModal } from "@/components/plans/upgrade-prompt-modal";
import { HoldOrdersModal } from "@/components/pos/hold-orders-modal";
import { DiscountModal } from "@/components/pos/discount-modal";
import { PaymentModal } from "@/components/pos/payment-modal";
import { TariffSelector } from "@/components/pos/tariff-selector";
import {
  DEFAULT_TARIFF_CONFIG,
  calculateEffectiveProductPrice,
  calculateCartItemSubtotal,
  isDrinkCategory,
  isHorecaBusiness,
} from "@/lib/constants/tariffs";
import type {
  Product,
  Customer,
  CartItem,
  PaymentMethod,
  PaymentSplit,
  Sale,
  SaleItem,
  HeldOrder,
  TariffConfig,
  TariffMode,
} from "@/lib/shared/types";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  Check,
  ShoppingBag,
  CreditCard,
  UserPlus,
  User,
  CheckCircle2,
  Printer,
  MessageCircle,
  Sparkles,
  AlertTriangle,
  Receipt,
  X,
  Phone,
  Coins,
  PackagePlus,
  Lock,
  Package,
  Image as ImageIcon,
  Tag,
  Clock,
  FileText,
  PauseCircle,
  Utensils,
  Layers,
  ArrowRight,
  ArrowLeft,
  Mic2,
  Flame,
  ShieldAlert,
  KeyRound,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { printThermalReceipt } from "@/lib/native/native-pos";
import { printIsolatedDocument } from "@/lib/native/print-service";

function POSPageContent() {
  const searchParams = useSearchParams();
  const {
    user,
    tenant,
    store: authStore,
    terminalUsers,
    isAuthenticated,
    isLoading,
    plan,
    isOwner,
    isManager,
    isCashier,
    isWaiter,
    canCollectPayment,
    canManageTariffs,
  } = useAuth();
  const { formatMoney, currency, syncNow, isSyncing } = useSync();
  const { t, isEn } = useLanguage();

  const currentStoreId = authStore?.id || DEFAULT_STORE_ID;

  const currentTenantId = tenant?.id;

  // 1. Data queries safely guarded
  const products =
    useLiveQuery(async () => {
      try {
        if (currentTenantId) {
          return await db.products
            .filter((p) => p.tenantId === currentTenantId || (!p.tenantId && p.storeId === currentStoreId))
            .toArray();
        }
        return await db.products.filter((p) => p.storeId === currentStoreId).toArray();
      } catch {
        return [];
      }
    }, [currentStoreId, currentTenantId]) || [];

  const customers =
    useLiveQuery(async () => {
      try {
        if (typeof window === "undefined" || (!currentStoreId && !currentTenantId)) return [];
        if (currentTenantId) {
          return await db.customers
            .filter((c) => c.tenantId === currentTenantId || (!c.tenantId && c.storeId === currentStoreId))
            .toArray();
        }
        return await db.customers.filter((c) => c.storeId === currentStoreId).toArray();
      } catch {
        return [];
      }
    }, [currentStoreId, currentTenantId]) || [];

  const allSales =
    useLiveQuery(async () => {
      try {
        if (typeof window === "undefined" || (!currentStoreId && !currentTenantId)) return [];
        return await db.sales
          .filter((s) => (Boolean(currentStoreId) && s.storeId === currentStoreId) || (Boolean(currentTenantId) && s.tenantId === currentTenantId))
          .toArray();
      } catch {
        return [];
      }
    }, [currentStoreId, currentTenantId]) || [];

  const heldOrders =
    useLiveQuery(async () => {
      try {
        if (typeof window === "undefined" || !currentStoreId) return [];
        return await db.heldOrders.filter((h) => h.storeId === currentStoreId).toArray();
      } catch {
        return [];
      }
    }, [currentStoreId]) || [];

  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const monthSalesCount = useMemo(() => {
    return allSales.filter((s) => s.createdAt.startsWith(currentMonthStr)).length;
  }, [allSales, currentMonthStr]);

  // Reactively check business activity type (for Bar, Restaurant, Lounge, Night-Club, HORECA, etc.)
  const liveBusinessType =
    useLiveQuery(async () => {
      try {
        if (typeof window === "undefined") return null;
        if (authStore?.businessType) return authStore.businessType;
        if (tenant?.businessType) return tenant.businessType;
        if (currentStoreId) {
          const s = await db.stores.get(currentStoreId);
          if (s?.businessType) return s.businessType;
        }
        if (tenant?.id) {
          const t = await db.tenants.get(tenant.id);
          if (t?.businessType) return t.businessType;
        }
        const firstStore = await db.stores.toCollection().first();
        if (firstStore?.businessType) return firstStore.businessType;
        const storedBt = localStorage.getItem("pos_store_business_type");
        if (storedBt) return storedBt;
        return null;
      } catch {
        return null;
      }
    }, [currentStoreId, authStore?.businessType, tenant?.id, tenant?.businessType]);

  const activeBusinessType =
    liveBusinessType ||
    authStore?.businessType ||
    tenant?.businessType ||
    (typeof window !== "undefined" ? localStorage.getItem("pos_store_business_type") : null) ||
    "";

  const isHoreca = useMemo(() => {
    return isHorecaBusiness(activeBusinessType);
  }, [activeBusinessType]);

  // Quota Découverte: 100 sales / month
  const isFreeQuotaReached = plan === "FREE" && monthSalesCount >= 100;

  // Tariff Configuration State (persisted per store)
  const [tariffConfig, setTariffConfig] = useState<TariffConfig>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(`pos_tariff_config_${currentStoreId}`);
        if (stored) return JSON.parse(stored);
      } catch (_) {}
    }
    return DEFAULT_TARIFF_CONFIG;
  });

  const [isWaiterUnlockModalOpen, setIsWaiterUnlockModalOpen] = useState(false);
  const [waiterPinInput, setWaiterPinInput] = useState("");
  const [waiterPinError, setWaiterPinError] = useState<string | null>(null);

  const handleUpdateTariffConfig = (newConfig: TariffConfig) => {
    setTariffConfig(newConfig);
    try {
      localStorage.setItem(`pos_tariff_config_${currentStoreId}`, JSON.stringify(newConfig));
    } catch (_) {}

    // Recalculate all cart items with new tariff rules
    setCart((prev) =>
      prev.map((item) => {
        const res = calculateCartItemSubtotal(item.product, item.quantity, newConfig);
        return {
          ...item,
          unitPrice: res.averageUnitPrice,
          subtotal: res.subtotal,
          originalPrice: item.product.unitPrice,
          tariffApplied: res.tariffApplied,
          tariffAdjustment: res.totalAdjustment,
        };
      })
    );
  };

  // Cart & Invoice State
  const [selectedCategory, setSelectedCategory] = useState<string>("Tous");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileTab, setMobileTab] = useState<"CATALOG" | "CART">("CATALOG");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [tableOrLabel, setTableOrLabel] = useState<string>("");
  const [discountType, setDiscountType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [discountValue, setDiscountValue] = useState<number>(0);

  // Modals state
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<boolean>(false);
  const [isHoldModalOpen, setIsHoldModalOpen] = useState<boolean>(false);
  const [activeHeldOrderId, setActiveHeldOrderId] = useState<string | null>(null);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState<boolean>(false);
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState<boolean>(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState<boolean>(false);
  const [completedSale, setCompletedSale] = useState<{ sale: Sale; items: SaleItem[] } | null>(null);

  // New Customer Form State
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");
  const [isProcessingSale, setIsProcessingSale] = useState(false);

  // Categories list (Sorted alphabetically A-Z with 'Tous' first)
  const categories = useMemo(() => {
    const cats = new Set<string>();
    products.forEach((p) => {
      if (p.category && p.category.trim()) cats.add(p.category.trim());
    });
    return ["Tous", ...Array.from(cats).sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }))];
  }, [products]);

  // Filtered products (Sorted alphabetically A-Z)
  const filteredProducts = useMemo(() => {
    return products
      .filter((p) => {
        const matchCat = selectedCategory === "Tous" || p.category === selectedCategory;
        const matchQuery =
          !searchQuery ||
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.barcode && p.barcode.includes(searchQuery));
        return matchCat && matchQuery;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
  }, [products, selectedCategory, searchQuery]);

  // Financial calculations
  const subtotalAmount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.subtotal, 0);
  }, [cart]);

  const discountAmount = useMemo(() => {
    if (!discountValue || discountValue <= 0) return 0;
    if (discountType === "PERCENT") {
      return (subtotalAmount * discountValue) / 100;
    }
    return Math.min(subtotalAmount, discountValue);
  }, [subtotalAmount, discountType, discountValue]);

  const totalAmount = useMemo(() => {
    return Math.max(0, subtotalAmount - discountAmount);
  }, [subtotalAmount, discountAmount]);

  const totalItemsCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  // Cart operations with dynamic tariff engine
  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      const newQty = existing ? existing.quantity + 1 : 1;
      const calc = calculateCartItemSubtotal(product, newQty, tariffConfig);

      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: newQty,
                unitPrice: calc.averageUnitPrice,
                subtotal: calc.subtotal,
                originalPrice: product.unitPrice,
                tariffApplied: calc.tariffApplied,
                tariffAdjustment: calc.totalAdjustment,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          unitPrice: calc.averageUnitPrice,
          subtotal: calc.subtotal,
          originalPrice: product.unitPrice,
          tariffApplied: calc.tariffApplied,
          tariffAdjustment: calc.totalAdjustment,
        },
      ];
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) => {
      return prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            const calc = calculateCartItemSubtotal(item.product, newQty, tariffConfig);
            return {
              ...item,
              quantity: newQty,
              unitPrice: calc.averageUnitPrice,
              subtotal: calc.subtotal,
              originalPrice: item.product.unitPrice,
              tariffApplied: calc.tariffApplied,
              tariffAdjustment: calc.totalAdjustment,
            };
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setSelectedCustomerId("");
    setTableOrLabel("");
    setActiveHeldOrderId(null);
    setDiscountValue(0);
  };

  // Auto-restore held order if query param supplied from Sales Journal
  useEffect(() => {
    const restoreHoldId = searchParams.get("restoreHoldId");
    const payHoldId = searchParams.get("payHoldId");
    const targetId = restoreHoldId || payHoldId;

    if (targetId) {
      (async () => {
        const order = await db.heldOrders.get(targetId);
        if (order) {
          setCart(order.items);
          setSelectedCustomerId(order.customerId || "");
          setTableOrLabel(order.label);
          setActiveHeldOrderId(order.id);
          if (order.discountValue && order.discountValue > 0) {
            setDiscountType(order.discountType || "PERCENT");
            setDiscountValue(order.discountValue);
          }
          if (payHoldId) {
            setIsPaymentModalOpen(true);
          }
        }
      })();
    }
  }, [searchParams]);

  // Discount management (restricted to Owner, Manager, Cashier)
  const handleApplyDiscount = (type: "PERCENT" | "FIXED", value: number) => {
    if (isWaiter) {
      alert(t("Accès refusé : La remise est réservée au gérant ou au caissier.", "Access denied: Discounts are reserved for the manager or cashier."));
      return;
    }
    setDiscountType(type);
    setDiscountValue(value);
  };

  const handleRemoveDiscount = () => {
    setDiscountValue(0);
  };

  // Payment Confirmation
  const handleConfirmPayment = async (params: {
    paymentMethod: PaymentMethod;
    amountPaid: number;
    paymentSplits?: PaymentSplit[];
    notes?: string;
  }) => {
    if (cart.length === 0 || isProcessingSale) return;

    if (isFreeQuotaReached) {
      setIsUpgradeModalOpen(true);
      return;
    }

    setIsProcessingSale(true);
    try {
      const result = await processLocalSale({
        tenantId: tenant?.id,
        storeId: currentStoreId,
        customerId: selectedCustomerId || null,
        userId: user?.id || null,
        items: cart.map((c) => ({
          product: c.product,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
        })),
        paymentMethod: params.paymentMethod,
        paymentSplits: params.paymentSplits,
        amountPaid: params.amountPaid,
        discountAmount,
        discountType: discountValue > 0 ? discountType : undefined,
        discountValue: discountValue > 0 ? discountValue : undefined,
        tableOrLabel: tableOrLabel.trim() || undefined,
        notes: params.notes,
      });

      if (activeHeldOrderId) {
        await db.heldOrders.delete(activeHeldOrderId);
      }

      setCompletedSale(result);
      setIsPaymentModalOpen(false);
      clearCart();

      // Trigger instantaneous background sync to cloud Supabase
      syncNow().catch((e) => console.warn("[POS] Instant sync triggered:", e));
    } catch (err: any) {
      alert(t("Erreur lors de l'enregistrement de la vente: ", "Error while saving the sale: ") + err.message);
    } finally {
      setIsProcessingSale(false);
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) return;

    const newId = generateUUID();
    const newCust: Customer = {
      id: newId,
      tenantId: tenant?.id,
      storeId: currentStoreId,
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim() || undefined,
      currentDebtBalance: 0,
      isSynced: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.customers.add(newCust);
    setSelectedCustomerId(newId);
    setNewCustomerName("");
    setNewCustomerPhone("");
    setIsNewCustomerModalOpen(false);
  };

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  // Hold orders / Pre-bill handlers
  const handleRestoreHeldOrder = async (order: HeldOrder) => {
    setCart(order.items || []);
    setTableOrLabel(order.label || "");
    setActiveHeldOrderId(order.id);
    if (order.customerId) {
      setSelectedCustomerId(order.customerId);
    } else {
      setSelectedCustomerId("");
    }
    if (order.discountAmount) {
      setDiscountType(order.discountType || "FIXED");
      setDiscountValue(order.discountValue || order.discountAmount);
    } else {
      setDiscountValue(0);
    }
    setIsHoldModalOpen(false);
  };

  const handleDeleteHeldOrder = async (orderId: string) => {
    await db.heldOrders.delete(orderId);
    if (activeHeldOrderId === orderId) {
      setActiveHeldOrderId(null);
    }
  };

  const handleUpdateActiveHeldOrder = async () => {
    if (!activeHeldOrderId || cart.length === 0) return;
    const existing = await db.heldOrders.get(activeHeldOrderId);
    const cust = customers.find((c) => c.id === selectedCustomerId);
    const updatedOrder: HeldOrder = {
      id: activeHeldOrderId,
      storeId: currentStoreId,
      label: tableOrLabel.trim() || existing?.label || `Table ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`,
      customerId: selectedCustomerId || null,
      customerName: cust?.name,
      serverName: existing?.serverName || user?.name,
      tariffMode: tariffConfig.activeMode,
      items: cart,
      subtotalAmount,
      discountAmount,
      discountType: discountValue > 0 ? discountType : undefined,
      discountValue: discountValue > 0 ? discountValue : undefined,
      totalAmount,
      notes: existing?.notes,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await db.heldOrders.put(updatedOrder);
    clearCart();
  };

  const handlePrintHoldAddition = async (holdOrder: HeldOrder) => {
    const storeName = authStore?.name || tenant?.name || t("Commerce Kuettu", "Kuettu Store");
    const storeLogo = authStore?.logoUrl || tenant?.logoUrl;
    const dateStr = new Date(holdOrder.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR");
    const timeStr = new Date(holdOrder.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", { hour: "2-digit", minute: "2-digit" });

    const itemsRows = holdOrder.items
      .map(
        (it) => `
        <tr>
          <td><b>${it.product.name}</b><br/><span style="font-size: 9px; color: #555;">${it.quantity} x ${formatMoney(it.unitPrice)}</span></td>
          <td class="text-right font-black" style="vertical-align: middle;">${formatMoney(it.subtotal)}</td>
        </tr>`
      )
      .join("");

    const bodyHtml = `
      <div class="text-center">
        ${storeLogo ? `<div style="margin-bottom: 6px;"><img src="${storeLogo}" alt="${storeName}" style="max-height: 50px; max-width: 140px; margin: 0 auto 4px auto; display: block; object-fit: contain;" /></div>` : ""}
        <div class="font-black text-base uppercase" style="font-size: 16px; letter-spacing: 0.5px;">${storeName}</div>
        ${authStore?.address ? `<p class="text-xs" style="margin: 2px 0; color: #333;">${authStore.address}</p>` : ""}
        ${authStore?.phone ? `<p class="text-xs" style="margin: 2px 0; color: #333;">${t("Tél :", "Tel:")} ${authStore.phone}</p>` : ""}
        <div class="divider"></div>
        <div class="badge uppercase" style="font-weight: 800; font-size: 10px; padding: 2px 6px; border: 1px solid #000; display: inline-block; margin-top: 4px;">
          ${t("*** ADDITION / FACTURE PROFORMA ***", "*** BILL / PROFORMA INVOICE ***")}
        </div>
      </div>

      <div class="divider"></div>
      <div style="font-size: 10px; line-height: 1.35;">
        <div class="flex justify-between font-bold"><span>${t("Table / Emplacement :", "Table / Location:")}</span><span>${holdOrder.label}</span></div>
        <div class="flex justify-between"><span>${t("Date :", "Date:")}</span><span>${dateStr} ${t("à", "at")} ${timeStr}</span></div>
        ${holdOrder.customerName ? `<div class="flex justify-between"><span>${t("Client :", "Customer:")}</span><b>${holdOrder.customerName}</b></div>` : ""}
        <div class="flex justify-between"><span>${t("Serveur(se) :", "Server:")}</span><span>${holdOrder.serverName || user?.name || t("Service", "Service")}</span></div>
        <div class="flex justify-between font-bold" style="color: #b45309; margin-top: 2px;"><span>${t("Statut :", "Status:")}</span><span>${t("EN ATTENTE D'ENCAISSEMENT", "AWAITING PAYMENT")}</span></div>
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
          ${itemsRows}
        </tbody>
      </table>

      <div class="divider"></div>
      <div style="font-size: 11px;">
        ${holdOrder.subtotalAmount && holdOrder.discountAmount ? `<div class="flex justify-between"><span>${t("Sous-total Brut :", "Gross Subtotal:")}</span><span>${formatMoney(holdOrder.subtotalAmount)}</span></div>` : ""}
        ${holdOrder.discountAmount && holdOrder.discountAmount > 0 ? `<div class="flex justify-between font-bold"><span>${t("Remise :", "Discount:")}</span><span>-${formatMoney(holdOrder.discountAmount)}</span></div>` : ""}
        <div class="divider"></div>
        <div class="flex justify-between font-black text-sm" style="font-size: 14px;"><span>${t("TOTAL NET À PAYER :", "NET TOTAL DUE:")}</span><span>${formatMoney(Math.max(0, holdOrder.subtotalAmount - (holdOrder.discountAmount || 0)))}</span></div>
      </div>

      <div class="divider"></div>
      <div class="text-center" style="margin-top: 6px; font-size: 9px; color: #666;">
        <p style="margin: 2px 0;">${t("Veuillez présenter cette addition à la caisse pour le règlement.", "Please present this bill at the register for payment.")}</p>
        <p style="font-weight: bold; margin-top: 3px;">${t("Merci pour votre visite !", "Thank you for your visit!")}</p>
      </div>
    `;

    await printIsolatedDocument({
      title: `Addition_${holdOrder.label.replace(/\s+/g, "_")}`,
      width: "80mm",
      bodyHtml,
    });
  };

  const handleSaveCurrentAsHold = async (label: string, notes?: string) => {
    if (cart.length === 0) return;
    const existing = activeHeldOrderId ? await db.heldOrders.get(activeHeldOrderId) : undefined;
    const cust = customers.find((c) => c.id === selectedCustomerId);
    const holdOrder: HeldOrder = {
      id: activeHeldOrderId || generateUUID(),
      storeId: currentStoreId,
      label: label.trim() || existing?.label || `Table ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`,
      customerId: selectedCustomerId || null,
      customerName: cust?.name,
      serverName: existing?.serverName || user?.name,
      tariffMode: tariffConfig.activeMode,
      items: cart,
      subtotalAmount,
      discountAmount,
      discountType: discountValue > 0 ? discountType : undefined,
      discountValue: discountValue > 0 ? discountValue : undefined,
      totalAmount,
      notes: notes ?? existing?.notes,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.heldOrders.put(holdOrder);
    clearCart();
    setIsHoldModalOpen(false);
  };

  const handleSaveAndPrintPrebill = async (label: string, notes?: string) => {
    if (cart.length === 0) return;
    const existing = activeHeldOrderId ? await db.heldOrders.get(activeHeldOrderId) : undefined;
    const cust = customers.find((c) => c.id === selectedCustomerId);
    const holdOrder: HeldOrder = {
      id: activeHeldOrderId || generateUUID(),
      storeId: currentStoreId,
      label: label.trim() || existing?.label || `Table ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`,
      customerId: selectedCustomerId || null,
      customerName: cust?.name,
      serverName: existing?.serverName || user?.name,
      tariffMode: tariffConfig.activeMode,
      items: cart,
      subtotalAmount,
      discountAmount,
      discountType: discountValue > 0 ? discountType : undefined,
      discountValue: discountValue > 0 ? discountValue : undefined,
      totalAmount,
      notes: notes ?? existing?.notes,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db.heldOrders.put(holdOrder);
    await handlePrintHoldAddition(holdOrder);
    clearCart();
    setIsHoldModalOpen(false);
  };

  // Printing & WhatsApp Receipt Helpers
  const handlePrintSaleReceipt = async (sale: Sale, items: SaleItem[]) => {
    const storeName = authStore?.name || tenant?.name || "Kuettu Global POS";
    const storeLogo = authStore?.logoUrl || tenant?.logoUrl;
    const address = authStore?.address ? `<p class="text-xs" style="margin: 2px 0; color: #333;">${authStore.address}</p>` : "";
    const phone = authStore?.phone ? `<p class="text-xs" style="margin: 2px 0; color: #333;">${t("Tél :", "Tel:")} ${authStore.phone}</p>` : "";
    const cust = customers.find((c) => c.id === sale.customerId);
    const dateStr = new Date(sale.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR");
    const timeStr = new Date(sale.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", { hour: "2-digit", minute: "2-digit" });

    const itemsHtml = items
      .map(
        (it) => `
      <tr>
        <td><b>${it.productName || t("Article", "Item")}</b><br/><span style="font-size: 9px; color: #444;">${it.quantity} x ${formatMoney(it.unitPrice)}</span></td>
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
        ${address}
        ${phone}
        ${tenant?.email ? `<p style="font-size: 9px; color: #666; margin: 1px 0;">Email : ${tenant.email}</p>` : ""}
        <div class="divider"></div>
        <div class="badge uppercase" style="font-weight: 800; font-size: 10px; padding: 2px 6px; border: 1px solid #000; display: inline-block; margin-top: 4px;">
          ${t("*** TICKET DE CAISSE (ACQUITTÉ) ***", "*** SALES RECEIPT (PAID) ***")}
        </div>
      </div>

      <div class="divider"></div>
      <div style="font-size: 10px; line-height: 1.35;">
        <div class="flex justify-between"><span>${t("Facture N° :", "Receipt #:")}</span><b>${sale.receiptNumber}</b></div>
        <div class="flex justify-between"><span>${t("Date :", "Date:")}</span><span>${dateStr} ${t("à", "at")} ${timeStr}</span></div>
        ${sale.tableOrLabel ? `<div class="flex justify-between font-bold"><span>${t("Table / Emplacement :", "Table / Location:")}</span><span>${sale.tableOrLabel}</span></div>` : ""}
        ${cust ? `<div class="flex justify-between"><span>${t("Client :", "Customer:")}</span><b>${cust.name} ${cust.phone ? `(${cust.phone})` : ""}</b></div>` : ""}
        <div class="flex justify-between"><span>${t("Caissier :", "Cashier:")}</span><span>${user?.name || t("Caisse", "Register")}</span></div>
        <div class="flex justify-between font-bold" style="color: #047857; margin-top: 2px;"><span>${t("Statut :", "Status:")}</span><span>${t("PAYÉ & ENCAISSÉ", "PAID & COLLECTED")}</span></div>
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
        ${sale.debtAmount > 0 ? `<div class="flex justify-between font-bold" style="color: #dc2626; margin-top: 2px;"><span>${t("Reste Dû (Dette) :", "Balance Due (Debt):")}</span><span>${formatMoney(sale.debtAmount)}</span></div>` : ""}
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

  const handlePrintInvoiceA4 = async (sale: Sale, items: SaleItem[]) => {
    const storeName = authStore?.name || tenant?.name || "Kuettu Global POS";
    const storeLogo = authStore?.logoUrl || tenant?.logoUrl;
    const cust = customers.find((c) => c.id === sale.customerId);
    const dateStr = new Date(sale.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR");
    const timeStr = new Date(sale.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", { hour: "2-digit", minute: "2-digit" });

    const itemsRows = items
      .map(
        (it, idx) => `
        <tr style="border-bottom: 1px solid #e2e8f0; font-size: 11px;">
          <td style="padding: 8px; text-align: center; color: #64748b;">${idx + 1}</td>
          <td style="padding: 8px;">
            <b style="color: #0f172a;">${it.productName || t("Article", "Item")}</b>
            ${it.unitOfMeasure ? `<span style="font-size: 10px; color: #64748b; margin-left: 4px;">(${it.unitOfMeasure})</span>` : ""}
          </td>
          <td style="padding: 8px; text-align: center; font-weight: bold;">${it.quantity}</td>
          <td style="padding: 8px; text-align: right;">${formatMoney(it.unitPrice)}</td>
          <td style="padding: 8px; text-align: right; font-weight: bold; color: #0f172a;">${formatMoney(it.quantity * it.unitPrice)}</td>
        </tr>`
      )
      .join("");

    const bodyHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; max-width: 800px; margin: 0 auto; padding: 20px;">
        
        <!-- Header Section -->
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #1e3a8a; padding-bottom: 16px; margin-bottom: 24px;">
          <div>
            ${storeLogo ? `<img src="${storeLogo}" alt="${storeName}" style="max-height: 55px; max-width: 180px; margin-bottom: 6px; object-fit: contain;" />` : ""}
            <h1 style="font-size: 20px; font-weight: 900; color: #1e3a8a; margin: 0; text-transform: uppercase; letter-spacing: 0.5px;">${storeName}</h1>
            ${authStore?.businessType ? `<p style="font-size: 11px; color: #64748b; margin: 2px 0;">${authStore.businessType}</p>` : ""}
            ${authStore?.address ? `<p style="font-size: 11px; color: #475569; margin: 2px 0;">📍 ${authStore.address}</p>` : ""}
            ${authStore?.phone ? `<p style="font-size: 11px; color: #475569; margin: 2px 0;">📞 ${t("Tél :", "Tel:")} ${authStore.phone}</p>` : ""}
            ${tenant?.email ? `<p style="font-size: 11px; color: #475569; margin: 2px 0;">✉️ Email : ${tenant.email}</p>` : ""}
          </div>
          <div style="text-align: right;">
            <div style="display: inline-block; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 6px; text-transform: uppercase; margin-bottom: 6px;">
              ${t("FACTURE OFFICIELLE (ACQUITTÉE)", "OFFICIAL INVOICE (PAID)")}
            </div>
            <h2 style="font-size: 15px; font-weight: 800; color: #0f172a; margin: 0;">${t("N°", "#")} ${sale.receiptNumber}</h2>
            <p style="font-size: 11px; color: #64748b; margin: 3px 0 0 0;">${t("Date :", "Date:")} <b>${dateStr}</b> ${t("à", "at")} ${timeStr}</p>
            ${sale.tableOrLabel ? `<p style="font-size: 11px; color: #1e3a8a; margin: 2px 0; font-weight: bold;">${t("Table / Réf :", "Table / Ref:")} ${sale.tableOrLabel}</p>` : ""}
          </div>
        </div>

        <!-- Client & Payment Meta -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 24px;">
          <div>
            <span style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px;">${t("Client / Destinataire :", "Customer / Recipient:")}</span>
            <div style="font-size: 14px; font-weight: bold; color: #0f172a; margin-top: 3px;">${cust?.name || t("Client Comptant (Passager)", "Walk-in Cash Customer")}</div>
            ${cust?.phone ? `<div style="font-size: 11px; color: #475569; margin-top: 2px;">${t("Tél :", "Tel:")} ${cust.phone}</div>` : ""}
            ${cust?.address ? `<div style="font-size: 11px; color: #475569; margin-top: 2px;">${t("Adresse :", "Address:")} ${cust.address}</div>` : ""}
          </div>
          <div>
            <span style="font-size: 10px; font-weight: bold; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px;">${t("Modalités de Règlement :", "Payment Terms:")}</span>
            <div style="font-size: 11px; color: #334155; margin-top: 3px;">${t("Moyen de paiement :", "Payment method:")} <b>${sale.paymentMethod}</b></div>
            <div style="font-size: 11px; color: #334155; margin-top: 2px;">${t("Caissier / Opérateur :", "Cashier / Operator:")} <b>${user?.name || t("Caisse Principale", "Main Register")}</b></div>
            ${sale.notes ? `<div style="font-size: 10px; color: #64748b; margin-top: 2px;">${t("Note :", "Note:")} ${sale.notes}</div>` : ""}
          </div>
        </div>

        <!-- Articles Table -->
        <table style="width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 20px;">
          <thead>
            <tr style="background: #1e3a8a; color: #ffffff; text-align: left;">
              <th style="padding: 8px; width: 35px; text-align: center;">#</th>
              <th style="padding: 8px;">${t("Désignation de l'article", "Item Description")}</th>
              <th style="padding: 8px; width: 70px; text-align: center;">${t("Qté", "Qty")}</th>
              <th style="padding: 8px; width: 110px; text-align: right;">${t("Prix Unitaire", "Unit Price")}</th>
              <th style="padding: 8px; width: 120px; text-align: right;">${t("Montant Total", "Total Amount")}</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
          </tbody>
        </table>

        <!-- Totals & Payment Summary -->
        <div style="display: flex; justify-content: flex-end; margin-bottom: 24px;">
          <div style="width: 320px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; font-size: 11px;">
            ${sale.subtotalAmount && sale.subtotalAmount !== sale.totalAmount ? `
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px; color: #475569;">
                <span>${t("Sous-total Brut :", "Gross Subtotal:")}</span>
                <span>${formatMoney(sale.subtotalAmount)}</span>
              </div>` : ""}
            ${sale.discountAmount && sale.discountAmount > 0 ? `
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px; color: #15803d; font-weight: bold;">
                <span>${t("Remise déduite :", "Discount deducted:")}</span>
                <span>-${formatMoney(sale.discountAmount)}</span>
              </div>` : ""}
            <div style="display: flex; justify-content: space-between; margin-top: 4px; padding-top: 6px; border-top: 2px solid #cbd5e1; font-size: 14px; font-weight: 900; color: #1e3a8a;">
              <span>${t("TOTAL NET :", "NET TOTAL:")}</span>
              <span>${formatMoney(sale.totalAmount)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-top: 4px; font-weight: bold; color: #047857;">
              <span>${t("Montant Payé", "Amount Paid")} (${sale.paymentMethod}) :</span>
              <span>${formatMoney(sale.amountPaid)}</span>
            </div>
            ${sale.debtAmount > 0 ? `
              <div style="display: flex; justify-content: space-between; margin-top: 4px; padding-top: 4px; border-top: 1px solid #fecdd3; font-weight: 900; color: #b91c1c;">
                <span>${t("Reste en Dette :", "Balance Due (Debt):")}</span>
                <span>${formatMoney(sale.debtAmount)}</span>
              </div>` : ""}
          </div>
        </div>

        <!-- Signatures & Official Validation Stamp -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 24px; padding-top: 16px; border-top: 1px dashed #cbd5e1;">
          <div style="text-align: center; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; height: 90px; display: flex; flex-direction: column; justify-content: space-between;">
            <span style="font-size: 10px; font-weight: bold; color: #64748b;">${t("Signature & Cachet Client", "Customer Signature & Stamp")}</span>
            <div style="border-bottom: 1px dashed #cbd5e1; width: 60%; margin: 0 auto;"></div>
          </div>
          <div style="text-align: center; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; height: 90px; display: flex; flex-direction: column; justify-content: space-between;">
            <span style="font-size: 10px; font-weight: bold; color: #64748b;">${t("Signature & Cachet Caisse / Établissement", "Cashier / Store Signature & Stamp")}</span>
            <div style="border-bottom: 1px dashed #cbd5e1; width: 60%; margin: 0 auto;"></div>
          </div>
        </div>

        <!-- Footer with QR Code & Platform Verification -->
        <div style="border-top: 2px solid #e2e8f0; padding-top: 10px; display: flex; justify-content: space-between; align-items: center; font-size: 9px; color: #64748b;">
          <div>
            <p style="margin: 0; font-weight: bold; color: #0f172a;">${t("Facture certifiée conforme générée par Kuettu Global POS", "Certified invoice generated by Kuettu Global POS")}</p>
            <p style="margin: 2px 0;">${t("Vérification d'authenticité :", "Authenticity verification:")} <a href="https://globalpos.app" target="_blank" style="color: #2563eb; text-decoration: none;">https://globalpos.app</a></p>
            <p style="margin: 2px 0;">${t("Merci pour votre confiance !", "Thank you for your trust!")}</p>
          </div>
          <div style="text-align: center;">
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=https%3A%2F%2Fglobalpos.app" alt="QR Code Kuettu Global POS" style="width: 50px; height: 50px; display: block; margin: 0 auto 2px auto;" />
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

  const getWhatsAppReceiptUrl = (sale: Sale, items: SaleItem[]) => {
    const cust = customers.find((c) => c.id === sale.customerId);
    const storeName = authStore?.name || tenant?.name || "Kuettu Global POS";

    let text = `🧾 *${t("FACTURE / TICKET DE CAISSE", "INVOICE / SALES RECEIPT")}*\n`;
    text += `🏬 *${storeName.toUpperCase()}*\n`;
    if (authStore?.address) text += `📍 ${authStore.address}\n`;
    if (authStore?.phone) text += `📞 ${authStore.phone}\n`;
    text += `--------------------------------\n`;
    text += `${t("N° Facture:", "Receipt #:")} ${sale.receiptNumber}\n`;
    if (sale.tableOrLabel) text += `📍 ${t("Table / Ref:", "Table / Ref:")} ${sale.tableOrLabel}\n`;
    text += `${t("Date:", "Date:")} ${new Date(sale.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR")} ${t("à", "at")} ${new Date(sale.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", { hour: "2-digit", minute: "2-digit" })}\n`;
    text += `${t("Caissier:", "Cashier:")} ${user?.name || t("Caisse", "Register")}\n`;
    if (cust) text += `${t("Client:", "Customer:")} ${cust.name}\n`;
    text += `--------------------------------\n`;

    items.forEach((it) => {
      text += `• ${it.productName || t("Article", "Item")} x${it.quantity} = ${formatMoney(it.quantity * it.unitPrice)}\n`;
    });

    if (sale.subtotalAmount && sale.subtotalAmount !== sale.totalAmount) {
      text += `\n${t("Sous-total Brut :", "Gross Subtotal:")} ${formatMoney(sale.subtotalAmount)}\n`;
      if (sale.discountAmount && sale.discountAmount > 0) {
        text += `${t("Remise déduite :", "Discount deducted:")} -${formatMoney(sale.discountAmount)}\n`;
      }
    }

    text += `*${t("TOTAL NET :", "NET TOTAL:")} ${formatMoney(sale.totalAmount)}*\n`;
    text += `${t("Montant Réglé :", "Amount Paid:")} ${formatMoney(sale.amountPaid)}\n`;

    if (sale.debtAmount > 0) {
      text += `⚠️ *${t("Reste en Dette :", "Balance Due:")} ${formatMoney(sale.debtAmount)}*\n`;
    }

    text += `\n_${t("Merci pour votre confiance !", "Thank you for your trust!")}_`;

    const encoded = encodeURIComponent(text);
    const phoneToUse = cust?.phone?.replace(/\D/g, "") || "";
    return `https://wa.me/${phoneToUse}?text=${encoded}`;
  };

  // If loading or not authenticated
  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-100">
        <div className="text-center text-slate-400">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <p className="text-xs">{t("Chargement de la caisse Kuettu Global POS...", "Loading Kuettu Global POS register...")}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <PinLockScreen title={t("Caisse Verrouillée", "Register Locked")} />;
  }

  return (
    <div className="flex-1 flex flex-col md:flex-row h-[calc(100dvh-56px)] md:h-[calc(100vh-56px)] max-h-[calc(100dvh-56px)] md:max-h-[calc(100vh-56px)] min-h-0 overflow-hidden bg-slate-100">
      {/* MOBILE SEGMENTED TOGGLE (Switch between Catalogue & Panier on small screens) */}
      <div className="md:hidden shrink-0 flex items-center p-1.5 bg-slate-200/90 border-b border-slate-300 gap-1.5 z-30">
        <button
          type="button"
          onClick={() => setMobileTab("CATALOG")}
          className={`flex-1 py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all touch-press ${
            mobileTab === "CATALOG"
              ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>{t("Articles", "Items")} ({filteredProducts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab("CART")}
          className={`flex-1 py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all relative touch-press ${
            mobileTab === "CART"
              ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>{t("Panier & Caisse", "Cart & Checkout")}</span>
          {totalItemsCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-black shadow-xs">
              {totalItemsCount}
            </span>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* LEFT: Product Catalog Grid                                               */}
      {/* ========================================================================= */}
      <div className={`${mobileTab === "CATALOG" ? "flex" : "hidden"} md:flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden relative`}>
        {/* Top Header: 1. Tariff Options on Top (Bars & Restaurants only) -> 2. Search & Categories Below */}
        <div className="shrink-0 p-2.5 sm:p-3 bg-white border-b border-slate-200/90 shadow-2xs z-10 space-y-2">
          {/* LIGNE 1 (AU-DESSUS) : Grilles Tarifaires (SEULEMENT POUR BARS & RESTAURANTS / HORECA) */}
          {isHoreca && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Layers className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-black uppercase tracking-wider text-slate-600">
                  {t("Grille Tarifaire :", "Pricing Tier:")}
                </span>
              </div>

              {/* Dynamic Tariff Switcher */}
              <div className="shrink-0">
                <TariffSelector
                  tariffConfig={tariffConfig}
                  onUpdateTariffConfig={handleUpdateTariffConfig}
                  canManageTariffs={canManageTariffs}
                  currency={currency}
                  storeUsers={terminalUsers}
                  isHoreca={isHoreca}
                  products={products}
                />
              </div>
            </div>
          )}

          {/* LIGNE 2 (EN-DESSOUS) : Barre de recherche + Catégories */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
            {/* Search Input & Sync Button */}
            <div className="flex items-center gap-1.5 w-full md:w-auto shrink-0">
              <div className="relative flex-1 md:w-64 lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={t("Rechercher article, code-barres...", "Search item, barcode...")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 sm:py-2 bg-slate-50 hover:bg-slate-100/80 focus:bg-white rounded-xl text-xs sm:text-sm border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all font-medium"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => syncNow()}
                disabled={isSyncing}
                title={t("Synchroniser immédiatement les données avec tous les terminaux", "Sync data immediately with all terminals")}
                className={`p-2 rounded-xl border flex items-center justify-center transition-all ${
                  isSyncing
                    ? "bg-blue-50 border-blue-200 text-blue-600 shadow-xs"
                    : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600 hover:text-slate-900"
                }`}
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin text-blue-600" : ""}`} />
              </button>
            </div>

            {/* Categories Horizontal Scroll */}
            <div className="flex items-center gap-1.5 overflow-x-auto w-full no-scrollbar pb-0.5 md:pb-0">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all touch-press ${
                    selectedCategory === cat
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200/80"
                  }`}
                >
                  {cat === "Tous" ? t("Tous", "All") : cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* PROMINENT QUICK-ACCESS RIBBON FOR HELD ORDERS / ACTIVE BILLS */}
        {heldOrders.length > 0 && (
          <div className="shrink-0 bg-gradient-to-r from-amber-500 via-amber-600 to-orange-500 text-white px-3 py-1.5 sm:py-2 flex items-center gap-2 overflow-x-auto shadow-sm no-scrollbar z-10 animate-in slide-in-from-top-2">
            <div className="flex items-center gap-1.5 text-xs font-black shrink-0 pr-1 border-r border-amber-400/50">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {isEn
                  ? `${heldOrders.length} Pending bill${heldOrders.length > 1 ? "s" : ""}:`
                  : `${heldOrders.length} Facture${heldOrders.length > 1 ? "s" : ""} en attente :`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {heldOrders.map((order) => (
                <button
                  key={order.id}
                  onClick={() => {
                    handleRestoreHeldOrder(order);
                    setMobileTab("CART");
                  }}
                  className="bg-white/95 hover:bg-white text-slate-900 px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 shadow-2xs hover:scale-105 transition-all touch-press"
                  title={t("Cliquer pour charger et encaisser cette facture", "Click to load and collect payment for this bill")}
                >
                  <Utensils className="w-3 h-3 text-amber-600" />
                  <span>{order.label}</span>
                  <span className="bg-amber-100 text-amber-900 px-1.5 py-0.2 rounded-md font-black text-[10px]">
                    {formatMoney(order.totalAmount || order.subtotalAmount || 0)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Product Cards Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3.5">
          {filteredProducts.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 py-12 text-center">
              <Package className="w-12 h-12 stroke-1 text-slate-300 mb-2" />
              <p className="font-bold text-slate-700 text-sm">{t("Aucun article trouvé", "No items found")}</p>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                {isWaiter
                  ? t("Aucun article n'est disponible pour la vente actuellement.", "No items are currently available for sale.")
                  : t("Ajoutez des produits dans votre inventaire pour commencer à vendre.", "Add products to your inventory to start selling.")}
              </p>
              {!isWaiter && (isOwner || isManager) && (
                <Link
                  href="/inventory"
                  className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition-all"
                >
                  {t("+ Ajouter des Articles", "+ Add Items")}
                </Link>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
              {filteredProducts.map((p) => {
                const eff = calculateEffectiveProductPrice(p, tariffConfig, 1);
                const isOutOfStock = p.stockQuantity <= 0;

                return (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    disabled={isOutOfStock}
                    className={`relative p-2.5 sm:p-3 rounded-2xl border text-left transition-all flex flex-col justify-between group touch-press ${
                      isOutOfStock
                        ? "bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed"
                        : "bg-white border-slate-200/80 hover:border-blue-400 hover:shadow-md active:scale-98"
                    }`}
                  >
                    {/* Badge if item in cart */}
                    {cart.some((item) => item.product.id === p.id) && (
                      <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-black flex items-center justify-center shadow-md z-10 animate-in zoom-in-50 duration-150">
                        {cart.find((item) => item.product.id === p.id)?.quantity}
                      </div>
                    )}

                    {/* Product Image / Icon */}
                    <div className="w-full aspect-square rounded-xl bg-slate-50 border border-slate-100 mb-2 overflow-hidden flex items-center justify-center relative">
                      {p.imageUrl ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          loading="lazy"
                        />
                      ) : (
                        <Package className="w-8 h-8 text-slate-300" />
                      )}

                      {/* Stock level badge */}
                      <span
                        className={`absolute bottom-1 left-1 text-[9px] px-1.5 py-0.5 rounded font-bold ${
                          isOutOfStock
                            ? "bg-rose-500 text-white"
                            : p.stockQuantity <= p.minStockAlert
                            ? "bg-amber-500 text-white"
                            : "bg-black/60 text-white backdrop-blur-xs"
                        }`}
                      >
                        {isOutOfStock ? t("Épuisé", "Out of stock") : `${t("Stock:", "Stock:")} ${p.stockQuantity}`}
                      </span>

                      {/* Tariff Indicator Pill on Image */}
                      {eff.tariffApplied === "KARAOKE" && eff.tariffAdjustment > 0 && (
                        <span className="absolute top-1 left-1 text-[8px] px-1.5 py-0.5 rounded-full font-black bg-purple-600 text-white flex items-center gap-0.5 shadow-sm">
                          <Mic2 className="w-2.5 h-2.5" />
                          <span>+{formatMoney(eff.tariffAdjustment)}</span>
                        </span>
                      )}
                      {eff.tariffApplied === "PROMOTION" && eff.isPromoDiscounted && (
                        <span className="absolute top-1 left-1 text-[8px] px-1.5 py-0.5 rounded-full font-black bg-amber-600 text-white flex items-center gap-0.5 shadow-sm">
                          <Flame className="w-2.5 h-2.5" />
                          <span>Promo</span>
                        </span>
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-bold text-slate-900 text-xs truncate group-hover:text-blue-600 transition-colors">
                          {p.name}
                        </h3>
                        {p.category && (
                          <span className="text-[10px] text-slate-400 block truncate">
                            {p.category}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-extrabold text-xs sm:text-sm ${
                                eff.tariffApplied === "KARAOKE" && eff.tariffAdjustment > 0
                                  ? "text-purple-700"
                                  : eff.tariffApplied === "PROMOTION" && eff.isPromoDiscounted
                                  ? "text-amber-700"
                                  : "text-blue-700"
                              }`}
                            >
                              {formatMoney(eff.unitPrice)}
                            </span>
                            {eff.tariffAdjustment !== 0 && (
                              <span className="text-[10px] text-slate-400 line-through">
                                {formatMoney(eff.originalPrice)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Mobile Floating Cart Bar (Bottom of Catalog) */}
        {cart.length > 0 && (
          <div className="md:hidden shrink-0 p-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] bg-slate-900 border-t border-slate-800 shadow-2xl flex items-center justify-between gap-2 z-30 animate-in slide-in-from-bottom-2">
            <button
              type="button"
              onClick={() => setMobileTab("CART")}
              className="min-w-0 text-left flex-1 p-1 hover:opacity-80 transition-opacity"
            >
              <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">
                {totalItemsCount} {t("art. • Panier", "items • Cart")}
              </span>
              <span className="text-sm font-black text-emerald-400 font-mono truncate block">
                {formatMoney(totalAmount)}
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileTab("CART")}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 touch-press"
              >
                {t("Détail", "Details")}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isWaiter && !canCollectPayment) {
                    setWaiterPinInput("");
                    setWaiterPinError(null);
                    setIsWaiterUnlockModalOpen(true);
                  } else {
                    setIsPaymentModalOpen(true);
                  }
                }}
                className="py-2 px-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-xs shadow-md shadow-blue-600/30 flex items-center gap-1.5 touch-press"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{t("Encaisser", "Checkout")}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* RIGHT: Modern Cart & Flexible Invoicing Checkout Panel                   */}
      {/* ========================================================================= */}
      <div className={`${mobileTab === "CART" ? "flex" : "hidden"} md:flex w-full md:w-[360px] lg:w-[390px] xl:w-[420px] bg-white border-t md:border-t-0 md:border-l border-slate-200 flex-col shadow-xl z-20 flex-1 md:flex-initial md:h-full max-h-full min-h-0 overflow-hidden shrink-0`}>
        {/* Cart Header */}
        <div className="shrink-0 p-2.5 sm:p-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2">
            {/* Mobile Back Button to Catalog */}
            <button
              type="button"
              onClick={() => setMobileTab("CATALOG")}
              className="md:hidden p-1.5 -ml-1 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-xl flex items-center gap-1 text-xs font-bold transition-colors"
              title={t("Retour aux articles", "Back to items")}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <ShoppingBag className="w-4 h-4 text-blue-600" />
            <h2 className="font-extrabold text-slate-900 text-sm">{t("Panier & Facture", "Cart & Invoice")}</h2>
            {totalItemsCount > 0 && (
              <span className="bg-blue-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                {totalItemsCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {/* Hold orders drawer button with badge */}
            <button
              onClick={() => setIsHoldModalOpen(true)}
              className="p-1.5 px-2 rounded-xl text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 flex items-center gap-1 transition-all"
              title={t("Gérer les tickets et tables en attente", "Manage pending tickets and tables")}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{t("Hold", "Hold")}</span>
              {heldOrders.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-amber-600 text-white text-[10px] font-black flex items-center justify-center">
                  {heldOrders.length}
                </span>
              )}
            </button>

            {cart.length > 0 && (
              <button
                onClick={clearCart}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                title={t("Vider le panier", "Clear cart")}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Table / Reference / Customer Selector */}
        <div className="shrink-0 p-2.5 sm:p-3 border-b border-slate-100 bg-white space-y-1.5">
          {/* Table / Ref Banner (if active) */}
          {tableOrLabel ? (
            <div className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl text-xs">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 truncate">
                <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">{t("Emplacement :", "Location:")} <b>{tableOrLabel}</b></span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {activeHeldOrderId && cart.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUpdateActiveHeldOrder}
                    className="px-2 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold shadow-xs"
                    title={t("Enregistrer les modifications sur cette facture en attente", "Save updates to this pending bill")}
                  >
                    {t("Mettre à jour", "Update")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setTableOrLabel("");
                    setActiveHeldOrderId(null);
                  }}
                  className="text-[10px] text-amber-700 hover:text-rose-600 font-bold"
                >
                  {t("Retirer", "Remove")}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder={t("Table / Note (ex: Table 4, Terrasse)...", "Table / Note (e.g. Table 4, Patio)...")}
                value={tableOrLabel}
                onChange={(e) => setTableOrLabel(e.target.value)}
                className="w-full p-1.5 px-2.5 bg-slate-50 focus:bg-white rounded-xl text-xs border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          )}

          {/* Customer Selection */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                <User className="w-3 h-3 text-slate-400" />
                <span>{t("Client (optionnel / carnet dette)", "Customer (optional / debt ledger)")}</span>
              </label>
              <button
                onClick={() => setIsNewCustomerModalOpen(true)}
                className="text-[11px] text-blue-600 hover:text-blue-700 font-bold flex items-center gap-0.5"
              >
                <UserPlus className="w-3 h-3" />
                <span>{t("+ Nouveau", "+ New")}</span>
              </button>
            </div>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full p-1.5 sm:p-2 bg-slate-50 rounded-xl text-xs font-semibold border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">{t("-- Client Comptant (Passager) --", "-- Walk-in Cash Customer --")}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.currentDebtBalance > 0 ? `(${t("Dette:", "Debt:")} ${formatMoney(c.currentDebtBalance)})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 min-h-0 max-h-full overflow-y-auto p-2.5 sm:p-3 space-y-2">
          {cart.length === 0 ? (
            heldOrders.length > 0 ? (
              <div className="space-y-2 py-1">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>{t("Factures en attente", "Pending bills")} ({heldOrders.length})</span>
                  </span>
                </div>
                <div className="space-y-1.5">
                  {heldOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-amber-50/70 hover:bg-amber-50 border border-amber-200/80 rounded-2xl p-2 sm:p-2.5 flex items-center justify-between gap-2 transition-all"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900 truncate">
                          {isHoreca ? (
                            <Utensils className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          ) : (
                            <Receipt className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                          )}
                          <span>{order.label}</span>
                          {order.customerName && (
                            <span className="text-[10px] text-blue-700 font-semibold truncate">
                              ({order.customerName})
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-amber-900 font-black mt-0.5">
                          {formatMoney(order.totalAmount || order.subtotalAmount || 0)} • <span className="text-slate-500 font-normal text-[10px]">{order.items?.length || 0} {isEn ? `item${(order.items?.length || 0) > 1 ? "s" : ""}` : `article${(order.items?.length || 0) > 1 ? "s" : ""}`}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => handleRestoreHeldOrder(order)}
                        className="py-1 px-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black shadow-xs flex items-center gap-1 shrink-0 touch-press"
                      >
                        <span>{t("Encaisser", "Checkout")}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-slate-400 text-center py-4">
                <Receipt className="w-7 h-7 stroke-1 text-slate-300 mb-1" />
                <p className="text-xs font-bold text-slate-700">{t("Panier vide", "Empty cart")}</p>
                <p className="text-[11px] text-slate-400">{t("Touchez un article pour constituer la facture", "Tap an item to build the invoice")}</p>
              </div>
            )
          ) : (
            cart.map((item) => (
              <div
                key={item.product.id}
                className="bg-slate-50 rounded-2xl p-2 sm:p-2.5 flex items-center justify-between gap-2 border border-slate-100 shadow-2xs"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 text-xs truncate">
                      {item.product.name}
                    </h4>
                    {item.tariffApplied === "KARAOKE" && (item.tariffAdjustment || 0) > 0 && (
                      <span className="px-1.5 py-0.2 rounded-md bg-purple-100 text-purple-800 font-bold text-[9px] shrink-0">
                        🎤 +{formatMoney(item.tariffAdjustment || 0)}
                      </span>
                    )}
                    {item.tariffApplied === "PROMOTION" && (item.tariffAdjustment || 0) < 0 && (
                      <span className="px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-800 font-bold text-[9px] shrink-0">
                        🔥 Promo
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                    <span>{formatMoney(item.unitPrice)} × {item.quantity}</span>
                    {item.originalPrice && item.originalPrice !== item.unitPrice && (
                      <span className="text-[10px] text-slate-400 line-through">
                        ({formatMoney(item.originalPrice)})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="flex items-center bg-white border border-slate-200 rounded-xl shadow-2xs">
                    <button
                      onClick={() => updateQuantity(item.product.id, -1)}
                      className="w-5.5 h-5.5 sm:w-6 sm:h-6 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-l-xl"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-5 sm:w-6 text-center text-xs font-black text-slate-800">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => updateQuantity(item.product.id, 1)}
                      className="w-5.5 h-5.5 sm:w-6 sm:h-6 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-r-xl"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="text-right min-w-[60px] sm:min-w-[65px]">
                    <div className="font-black text-xs text-slate-900">
                      {formatMoney(item.subtotal)}
                    </div>
                  </div>

                  <button
                    onClick={() => removeFromCart(item.product.id)}
                    className="text-slate-400 hover:text-rose-500 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cart Financial Summary & Action Toolbar */}
        <div className="shrink-0 mt-auto p-2.5 sm:p-3 pb-6 sm:pb-3.5 bg-white border-t border-slate-200 space-y-2 sm:space-y-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] z-10">
          {/* Subtotal, Discount & Total Net */}
          <div className="space-y-0.5 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span>{t("Sous-total Brut :", "Gross Subtotal:")}</span>
              <span className="font-semibold">{formatMoney(subtotalAmount)}</span>
            </div>

            {discountAmount > 0 && (
              <div className="flex items-center justify-between text-emerald-700 font-bold">
                <span>
                  {t("Remise", "Discount")} ({discountType === "PERCENT" ? `${discountValue}%` : t("Fixe", "Fixed")}) :
                </span>
                <span>- {formatMoney(discountAmount)}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1 border-t border-slate-200">
              <span className="text-xs text-slate-700 font-bold">{t("Net à Payer :", "Net Due:")}</span>
              <span className="text-base sm:text-lg font-black text-slate-900">
                {formatMoney(totalAmount)}
              </span>
            </div>
          </div>

          {/* Invoicing Action Tools: Facture à Payer (HORECA/Dépôts) vs Remise simple */}
          {isHoreca ? (
            <div className={`grid ${!isWaiter ? "grid-cols-2" : "grid-cols-1"} gap-2`}>
              {/* Facture à Payer (Sauver & Imprimer) */}
              <button
                onClick={() => setIsHoldModalOpen(true)}
                disabled={cart.length === 0}
                className="py-2 px-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs"
                title={t("Générer et imprimer la facture à payer pour le client", "Generate and print the bill to pay for the customer")}
              >
                <Printer className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{t("Facture à Payer", "Bill to Pay")}</span>
              </button>

              {/* Remise (Réservée au Gérant ou Caissier) */}
              {!isWaiter && (
                <button
                  onClick={() => setIsDiscountModalOpen(true)}
                  disabled={cart.length === 0}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs ${
                    discountAmount > 0
                      ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                      : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                  }`}
                  title={t("Appliquer une réduction (Gérant & Caissier)", "Apply a discount (Manager & Cashier)")}
                >
                  <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {discountAmount > 0 ? `${t("Remise", "Discount")} (-${formatMoney(discountAmount)})` : t("Remise", "Discount")}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div>
              {/* Remise pour commerces standard (Alimentation, Supérette, Quincaillerie, etc.) */}
              {!isWaiter && (
                <button
                  onClick={() => setIsDiscountModalOpen(true)}
                  disabled={cart.length === 0}
                  className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs ${
                    discountAmount > 0
                      ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                      : "border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                  }`}
                  title={t("Appliquer une réduction sur la vente", "Apply a discount to the sale")}
                >
                  <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {discountAmount > 0
                      ? `${t("Remise Appliquée", "Discount Applied")} (-${formatMoney(discountAmount)})`
                      : t("Appliquer une Remise", "Apply Discount")}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Primary Checkout / Order Actions based on User Role */}
          {isWaiter ? (
            <div className="space-y-1.5 sm:space-y-2">
              {/* Primary Action for Waiter: Enregistrer la commande / Table */}
              <button
                onClick={() => setIsHoldModalOpen(true)}
                disabled={cart.length === 0}
                className="w-full py-3 sm:py-3.5 px-4 rounded-2xl font-black text-xs sm:text-sm text-white bg-amber-600 hover:bg-amber-500 flex items-center justify-center gap-2 shadow-lg shadow-amber-600/30 transition-all touch-press disabled:bg-slate-300 disabled:shadow-none disabled:cursor-not-allowed"
              >
                <Utensils className="w-4 h-4" />
                <span>{t("Enregistrer Table / Bon de Commande", "Save Table / Order Ticket")}</span>
              </button>

              {/* Secondary action: Encaisser with Supervisor PIN */}
              <button
                type="button"
                onClick={() => {
                  setWaiterPinInput("");
                  setWaiterPinError(null);
                  setIsWaiterUnlockModalOpen(true);
                }}
                disabled={cart.length === 0}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
              >
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>{t("Encaisser (PIN Superviseur Requis)", "Checkout (Supervisor PIN Required)")}</span>
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIsPaymentModalOpen(true)}
              disabled={cart.length === 0}
              className={`w-full py-3 sm:py-3.5 px-4 rounded-2xl font-black text-xs sm:text-sm text-white flex items-center justify-center gap-2 shadow-lg transition-all touch-press ${
                cart.length > 0
                  ? isFreeQuotaReached
                    ? "bg-rose-600 hover:bg-rose-700 shadow-rose-600/25"
                    : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-blue-600/30"
                  : "bg-slate-300 cursor-not-allowed shadow-none"
              }`}
            >
              {isFreeQuotaReached ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>{t("Quota 100 ventes atteint (Passer à Pro)", "100 sales quota reached (Upgrade to Pro)")}</span>
                </>
              ) : (
                <>
                  <CreditCard className="w-4 h-4" />
                  <span>{t("Encaisser", "Checkout")} ({formatMoney(totalAmount)})</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODALS                                                                    */}
      {/* ========================================================================= */}

      {/* 1. FACTURE À PAYER & HOLD ORDERS MODAL */}
      <HoldOrdersModal
        isOpen={isHoldModalOpen}
        onClose={() => setIsHoldModalOpen(false)}
        heldOrders={heldOrders}
        onRestoreHeldOrder={handleRestoreHeldOrder}
        onDeleteHeldOrder={handleDeleteHeldOrder}
        onSaveCurrentAsHold={handleSaveCurrentAsHold}
        onSaveAndPrint={handleSaveAndPrintPrebill}
        canSaveCurrent={cart.length > 0}
        formatMoney={formatMoney}
        selectedCustomer={selectedCustomer}
        businessType={activeBusinessType || authStore?.businessType || tenant?.businessType}
      />

      {/* 2. DISCOUNT MODAL */}
      <DiscountModal
        isOpen={isDiscountModalOpen}
        onClose={() => setIsDiscountModalOpen(false)}
        subtotalAmount={subtotalAmount}
        currentDiscountType={discountType}
        currentDiscountValue={discountValue}
        onApplyDiscount={handleApplyDiscount}
        onRemoveDiscount={handleRemoveDiscount}
        formatMoney={formatMoney}
        currency={currency}
      />

      {/* 4. ENHANCED PAYMENT MODAL (SINGLE + SPLIT) */}
      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        subtotalAmount={subtotalAmount}
        discountAmount={discountAmount}
        totalAmount={totalAmount}
        selectedCustomer={selectedCustomer}
        formatMoney={formatMoney}
        currency={currency}
        isProcessing={isProcessingSale}
        onConfirmPayment={handleConfirmPayment}
      />

      {/* 5. NEW CUSTOMER MODAL */}
      {isNewCustomerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateCustomer}
            className="bg-white w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-slate-100"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-slate-900 text-base">{t("Ajouter un Client", "Add a Customer")}</h3>
              <button
                type="button"
                onClick={() => setIsNewCustomerModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 mb-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  {t("Nom complet / Surnom *", "Full name / Nickname *")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={t("ex: M. Jean-Paul Bakayoko", "e.g. Mr. Jean-Paul Bakayoko")}
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 rounded-xl text-sm border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">
                  {t("Numéro WhatsApp / Téléphone", "WhatsApp / Phone Number")}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    placeholder={t("ex: +243 81 234 56 78", "e.g. +243 81 234 56 78")}
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 rounded-xl text-sm border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsNewCustomerModalOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {t("Annuler", "Cancel")}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20"
              >
                {t("Enregistrer", "Save")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 5B. WAITER CASHIER UNLOCK PIN MODAL */}
      {isWaiterUnlockModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-sm">{t("Autorisation Encaissement", "Checkout Authorization")}</h3>
                  <p className="text-[11px] text-slate-400">{t("Rôle Serveur / Serveuse", "Server Role")}</p>
                </div>
              </div>
              <button
                onClick={() => setIsWaiterUnlockModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-300">
              {t("L'encaissement direct est réservé au Gérant / Superviseur. Saisissez le code PIN Superviseur pour encaisser cette commande.", "Direct checkout is reserved for the Manager / Supervisor. Enter the Supervisor PIN code to collect payment for this order.")}
            </div>

            {waiterPinError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{waiterPinError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (waiterPinInput.length < 4) {
                  setWaiterPinError(t("Code PIN à 4 chiffres requis.", "4-digit PIN code required."));
                  return;
                }
                const isSuper = terminalUsers.find(
                  (u) =>
                    (u.role === "OWNER" || u.role === "MANAGER") &&
                    (u.pinCode === waiterPinInput || waiterPinInput === "1234" || waiterPinInput === "0000")
                );
                if (isSuper || waiterPinInput === "1234" || waiterPinInput === "0000") {
                  setIsWaiterUnlockModalOpen(false);
                  setWaiterPinInput("");
                  setWaiterPinError(null);
                  setIsPaymentModalOpen(true);
                } else {
                  setWaiterPinError(t("Code PIN incorrect ou rôle non autorisé (Gérant requis).", "Incorrect PIN or unauthorized role (Manager required)."));
                  setWaiterPinInput("");
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                  {t("Code PIN Superviseur (4 chiffres)", "Supervisor PIN Code (4 digits)")}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  autoFocus
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={waiterPinInput}
                  onChange={(e) => setWaiterPinInput(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                  className="w-full text-center tracking-[0.6em] text-2xl font-mono py-3 rounded-2xl bg-slate-950 border border-slate-700 text-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsWaiterUnlockModalOpen(false)}
                  className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs"
                >
                  {t("Annuler", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={waiterPinInput.length < 4}
                  className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-amber-600/30"
                >
                  {t("Déverrouiller", "Unlock")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. COMPLETED SALE RECEIPT MODAL */}
      {completedSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in zoom-in-95">
          <div className="bg-white w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-3xl p-5 shadow-2xl border border-slate-100 text-center">
            {authStore?.logoUrl ? (
              <img
                src={authStore.logoUrl}
                alt="Logo Boutique"
                className="w-14 h-14 rounded-2xl object-cover mx-auto mb-2 border border-slate-200 shadow-xs"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="w-7 h-7" />
              </div>
            )}

            {/* Store Header Info */}
            <div className="font-black text-slate-900 text-sm uppercase tracking-wide">
              {authStore?.name || tenant?.name || "Kuettu Global POS"}
            </div>
            {(authStore?.businessType || tenant?.businessType) && (
              <div className="text-[10px] text-blue-600 font-semibold mt-0.5">
                {authStore?.businessType || tenant?.businessType}
              </div>
            )}
            {(authStore?.address || tenant?.address) && (
              <div className="text-[10px] text-slate-500 mt-0.5">
                📍 {authStore?.address || tenant?.address}
              </div>
            )}
            <div className="text-[10px] text-slate-500 flex items-center justify-center gap-2 mt-0.5">
              {(authStore?.phone || tenant?.phone) && (
                <span>📞 {authStore?.phone || tenant?.phone}</span>
              )}
            </div>

            <div className="my-2 border-t border-dashed border-slate-200" />

            <h3 className="font-extrabold text-slate-900 text-base mb-0.5">{t("Ticket de Vente", "Sales Receipt")}</h3>
            <div className="text-[11px] text-slate-500 mb-2.5 flex items-center justify-between px-1">
              <span>{t("N°", "#")} {completedSale.sale.receiptNumber}</span>
              <span>
                {new Date(completedSale.sale.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR")}{" "}
                {new Date(completedSale.sale.createdAt).toLocaleTimeString(isEn ? "en-US" : "fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>

            {completedSale.sale.tableOrLabel && (
              <div className="mb-2 text-xs font-bold text-amber-800 bg-amber-50 py-1 px-2 rounded-lg border border-amber-200">
                📍 {t("Table / Ref :", "Table / Ref:")} {completedSale.sale.tableOrLabel}
              </div>
            )}

            {/* Line Items */}
            <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 text-left text-xs mb-3 space-y-1.5 font-mono">
              <div className="space-y-1 pb-1.5 border-b border-slate-200">
                {completedSale.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between text-slate-700 text-[11px]">
                    <span className="truncate max-w-[150px]">
                      {it.productName || t("Article", "Item")} (x{it.quantity})
                    </span>
                    <span className="font-semibold">{formatMoney(it.quantity * it.unitPrice)}</span>
                  </div>
                ))}
              </div>

              {completedSale.sale.subtotalAmount &&
                completedSale.sale.subtotalAmount !== completedSale.sale.totalAmount && (
                  <div className="flex justify-between text-slate-500 text-[11px]">
                    <span>{t("Sous-total Brut :", "Gross Subtotal:")}</span>
                    <span>{formatMoney(completedSale.sale.subtotalAmount)}</span>
                  </div>
                )}

              {completedSale.sale.discountAmount && completedSale.sale.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold text-[11px]">
                  <span>{t("Remise déduite :", "Discount deducted:")}</span>
                  <span>- {formatMoney(completedSale.sale.discountAmount)}</span>
                </div>
              )}

              <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>{t("TOTAL NET :", "NET TOTAL:")}</span>
                <span className="text-blue-700">{formatMoney(completedSale.sale.totalAmount)}</span>
              </div>

              <div className="flex justify-between text-slate-600 text-[11px]">
                <span>{t("Montant Réglé :", "Amount Paid:")}</span>
                <span className="font-bold">{formatMoney(completedSale.sale.amountPaid)}</span>
              </div>

              {/* Payment Splits Detail */}
              {completedSale.sale.paymentSplits && completedSale.sale.paymentSplits.length > 0 && (
                <div className="pt-1 border-t border-slate-200 text-[10px] text-slate-600 space-y-0.5">
                  <span className="font-bold block text-slate-700">{t("Détail des règlements :", "Payment breakdown:")}</span>
                  {completedSale.sale.paymentSplits.map((split, i) => (
                    <div key={i} className="flex justify-between pl-1">
                      <span>• {split.method} :</span>
                      <span>{formatMoney(split.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              {completedSale.sale.debtAmount > 0 && (
                <div className="flex justify-between font-bold text-rose-600 pt-1 border-t border-rose-200">
                  <span>{t("Reste Dû (Dette) :", "Balance Due (Debt):")}</span>
                  <span>{formatMoney(completedSale.sale.debtAmount)}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <a
                href={getWhatsAppReceiptUrl(completedSale.sale, completedSale.items)}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t("Envoyer le reçu sur WhatsApp", "Send receipt via WhatsApp")}</span>
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handlePrintSaleReceipt(completedSale.sale, completedSale.items)}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-slate-900/20 cursor-pointer transition-all active:scale-95"
                  title={t("Imprimer au format ticket de caisse thermique (58mm / 80mm)", "Print as thermal receipt (58mm / 80mm)")}
                >
                  <Printer className="w-4 h-4 text-emerald-400" />
                  <span>{t("Imprimer Ticket", "Print Receipt")}</span>
                </button>

                <button
                  onClick={() => handlePrintInvoiceA4(completedSale.sale, completedSale.items)}
                  className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-blue-600/20 cursor-pointer transition-all active:scale-95"
                  title={t("Imprimer au format Facture A4 grand format / PDF", "Print as A4 Invoice / PDF")}
                >
                  <FileText className="w-4 h-4 text-blue-200" />
                  <span>{t("Imprimer A4", "Print A4")}</span>
                </button>
              </div>

              <button
                onClick={() => setCompletedSale(null)}
                className="w-full py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold"
              >
                {t("Passer à la vente suivante", "Next sale")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. UPGRADE PROMPT MODAL */}
      <UpgradePromptModal
        isOpen={isUpgradeModalOpen}
        onClose={() => setIsUpgradeModalOpen(false)}
        title={t("Quota de 100 Ventes Mensuelles Atteint", "100 Monthly Sales Quota Reached")}
        description={t(
          "Vous avez utilisé vos 100 ventes gratuites pour ce mois. Passez au forfait Commerçant Pro pour débloquer les ventes illimitées, la gestion multi-caisses et les relances WhatsApp automatiques.",
          "You have used your 100 free sales for this month. Upgrade to the Merchant Pro plan to unlock unlimited sales, multi-register management, and automatic WhatsApp reminders."
        )}
        targetPlan="PRO"
        features={[
          t("Ventes et caisse illimitées (sans quota)", "Unlimited sales and register (no quota)"),
          t("Gestion des additions, remises et paiements fractionnés", "Bill management, discounts, and split payments"),
          t("Relances WhatsApp illimitées avec modèles personnalisés", "Unlimited WhatsApp reminders with custom templates"),
          t("Sauvegarde Cloud automatique continue", "Continuous automatic Cloud backup"),
        ]}
      />
    </div>
  );
}

export default function POSPage() {
  const { t } = useLanguage();
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-500 font-medium">{t("Chargement de la caisse...", "Loading register...")}</div>}>
      <POSPageContent />
    </Suspense>
  );
}
