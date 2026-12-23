"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { adminFetch } from "@/lib/admin/admin-api";
import { TenantDetailsSidebar } from "@/components/admin/tenant-details-sidebar";
import { PaginationControl } from "@/components/shared/pagination-control";
import { AdminPasswordConfirmModal, type AdminActionType } from "@/components/admin/admin-password-confirm-modal";
import type { SubscriptionPlan, PaymentMethod } from "@/lib/shared/types";
import { getPlanPriceInfo } from "@/lib/constants/plans";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  Store as StoreIcon,
  Search,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Phone,
  ArrowRight,
  Sparkles,
  X,
  Building,
  User as UserIcon,
  Layers,
  RefreshCw,
  AlertCircle,
  Database,
  ExternalLink,
  ChevronRight,
  DollarSign,
  Gift,
  CreditCard,
  FileText,
  Clock,
  ShieldCheck,
  Eraser,
  MessageCircle,
} from "lucide-react";

interface TenantWithDetails {
  id: string;
  name: string;
  slug: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  businessType?: string | null;
  countryCode: string;
  currency: string;
  plan: SubscriptionPlan;
  planStatus: string;
  planExpiresAt?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  stores?: Array<{ id: string; name: string; address?: string | null; ownerName?: string | null; currency?: string; businessType?: string | null }>;
  users?: Array<{ id: string; name: string; phone?: string | null; email?: string | null; role: string; isActive: boolean; lastLoginAt?: string | null }>;
  subscriptions?: Array<{ id: string; plan: string; amount: number; currency: string; paymentMethod: string; paymentStatus: string; periodStart: string; periodEnd: string; createdAt: string }>;
  _count?: {
    products: number;
    sales: number;
    customers: number;
    subscriptions: number;
  };
}

export default function AdminTenantsPage() {
  const { t, isEn } = useLanguage();
  const [tenants, setTenants] = useState<TenantWithDetails[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [planFilter, setPlanFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, planFilter, statusFilter]);

  // Modals & Drawer state
  const [isAddTenantModalOpen, setIsAddTenantModalOpen] = useState(false);
  const [isEditTenantModalOpen, setIsEditTenantModalOpen] = useState(false);
  const [isChangePlanModalOpen, setIsChangePlanModalOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<TenantWithDetails | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sidebarTenant, setSidebarTenant] = useState<TenantWithDetails | null>(null);

  // Duplicate Resolution Modal State
  const [isDeduplicateModalOpen, setIsDeduplicateModalOpen] = useState(false);
  const [selectedDupGroup, setSelectedDupGroup] = useState<{
    name: string;
    primary: TenantWithDetails;
    duplicates: TenantWithDetails[];
  } | null>(null);
  const [isMergingDuplicates, setIsMergingDuplicates] = useState(false);

  // Security Confirmation Modal State (Delete, Clean, Suspend)
  const [securityModal, setSecurityModal] = useState<{
    isOpen: boolean;
    actionType: AdminActionType;
    tenant: TenantWithDetails | null;
  }>({
    isOpen: false,
    actionType: "DELETE",
    tenant: null,
  });
  const [isSecurityProcessing, setIsSecurityProcessing] = useState(false);

  // Form State for new boutique
  const [formName, setFormName] = useState("");
  const [formOwnerName, setFormOwnerName] = useState("");
  const [formPhone, setFormPhone] = useState("+243 ");
  const [formCurrency, setFormCurrency] = useState("CDF");
  const [formPlan, setFormPlan] = useState<SubscriptionPlan>("PRO");
  const [formAddress, setFormAddress] = useState("");
  const [formBusinessType, setFormBusinessType] = useState("");
  const [formPinCode, setFormPinCode] = useState("1234");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Plan change form state
  const [newPlanChoice, setNewPlanChoice] = useState<SubscriptionPlan>("PRO");
  const [isFreeActivation, setIsFreeActivation] = useState(false);
  const [planMonths, setPlanMonths] = useState(1);
  const [planAmount, setPlanAmount] = useState(30000);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [receiptRef, setReceiptRef] = useState("");
  const [freeReason, setFreeReason] = useState("Offre promotionnelle");

  // Notification Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const formatMoney = (amount: number, currency = "CDF") => {
    return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(amount || 0)} ${currency}`;
  };

  const loadTenants = useCallback(async () => {
    try {
      const res = await adminFetch<TenantWithDetails[]>("/api/v1/admin/tenants");
      if (res.success && Array.isArray(res.data)) {
        setTenants(res.data);
        setError(null);
      } else {
        setError(res.error || t("Erreur lors du chargement des boutiques", "Error loading stores"));
      }
    } catch (err: any) {
      setError(err.message || t("Erreur réseau", "Network error"));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [t]);

  useEffect(() => {
    loadTenants();
  }, [loadTenants]);

  const filteredTenants = useMemo(() => {
    return tenants.filter((ten) => {
      const matchSearch =
        !searchQuery ||
        ten.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (ten.phone && ten.phone.includes(searchQuery)) ||
        ten.slug.toLowerCase().includes(searchQuery.toLowerCase());
      const matchPlan = planFilter === "ALL" || ten.plan === planFilter;
      const matchStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && ten.isActive) ||
        (statusFilter === "SUSPENDED" && !ten.isActive);
      return matchSearch && matchPlan && matchStatus;
    });
  }, [tenants, searchQuery, planFilter, statusFilter]);

  const paginatedTenants = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTenants.slice(start, start + pageSize);
  }, [filteredTenants, currentPage, pageSize]);

  // Detect duplicate tenants with the same name (e.g. 2 Wake Up Restaurants)
  const duplicateGroups = useMemo(() => {
    const map: Record<string, TenantWithDetails[]> = {};
    for (const ten of tenants) {
      const norm = ten.name.trim().toLowerCase();
      if (!map[norm]) map[norm] = [];
      map[norm].push(ten);
    }
    return Object.entries(map)
      .filter(([_, list]) => list.length > 1)
      .map(([norm, list]) => {
        // Plan tier priority helper
        const getPlanWeight = (p?: string) => {
          switch (p) {
            case "ENTERPRISE": return 1000;
            case "PRO": return 500;
            case "STARTER": return 200;
            case "BASIC": return 100;
            default: return 0;
          }
        };

        // Prioritize paid plan tier, real non-test owners, then real data volume
        const sorted = [...list].sort((a, b) => {
          const planScoreA = getPlanWeight(a.plan);
          const planScoreB = getPlanWeight(b.plan);
          if (planScoreA !== planScoreB) {
            return planScoreB - planScoreA;
          }

          // Prioritize real non-empty owners with data
          const ownerA = a.users?.find((u) => u.role === "OWNER")?.name?.toLowerCase() || "";
          const ownerB = b.users?.find((u) => u.role === "OWNER")?.name?.toLowerCase() || "";
          const isTestA = ownerA.includes("apple") || ownerA.includes("fake");
          const isTestB = ownerB.includes("apple") || ownerB.includes("fake");
          if (isTestA !== isTestB) {
            return isTestA ? 1 : -1;
          }

          const scoreA =
            (a.stores?.length || 0) * 20 +
            (a._count?.sales || 0) * 10 +
            (a._count?.products || 0) * 5 +
            (a._count?.customers || 0) * 2 +
            (a.users?.length || 0);
          const scoreB =
            (b.stores?.length || 0) * 20 +
            (b._count?.sales || 0) * 10 +
            (b._count?.products || 0) * 5 +
            (b._count?.customers || 0) * 2 +
            (b.users?.length || 0);
          return scoreB - scoreA;
        });

        return {
          normalizedName: norm,
          name: sorted[0].name,
          primary: sorted[0],
          duplicates: sorted.slice(1),
          totalCount: sorted.length,
        };
      });
  }, [tenants]);

  const handleOpenDeduplicateModal = (group: typeof duplicateGroups[0]) => {
    setSelectedDupGroup(group);
    setIsDeduplicateModalOpen(true);
  };

  const handleMergeDuplicatesSubmit = async () => {
    if (!selectedDupGroup) return;
    setIsMergingDuplicates(true);
    try {
      const isWakeUp = selectedDupGroup.name.toLowerCase().includes("wake up");
      const endpoint = isWakeUp ? "/api/v1/admin/tenants/fix-wakeup" : "/api/v1/admin/tenants/deduplicate";
      const payload = isWakeUp
        ? {}
        : {
            primaryTenantId: selectedDupGroup.primary.id,
            duplicateTenantIds: selectedDupGroup.duplicates.map((d) => d.id),
            action: "MERGE",
          };

      const res = await adminFetch(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (res.success) {
        showToast(res.message || t(`Compte "${selectedDupGroup.name}" corrigé et consolidé avec succès !`, `Account "${selectedDupGroup.name}" fixed and consolidated successfully!`));
        setIsDeduplicateModalOpen(false);
        setSelectedDupGroup(null);
        loadTenants();
      } else {
        alert(res.error || t("Erreur lors de la fusion des doublons", "Error merging duplicates"));
      }
    } finally {
      setIsMergingDuplicates(false);
    }
  };

  const handleFixWakeUpDirectly = async () => {
    setIsRefreshing(true);
    try {
      const res = await adminFetch("/api/v1/admin/tenants/fix-wakeup", { method: "POST" });
      if (res.success) {
        showToast(t("Compte Wake Up Restaurant configuré : Patrick Mwisha, 1 dépôt, 143 articles, 0 ventes, 4 staff !", "Wake Up Restaurant account configured: Patrick Mwisha, 1 warehouse, 143 items, 0 sales, 4 staff!"));
        loadTenants();
      } else {
        alert(res.error || t("Erreur lors de la correction", "Error during correction"));
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleRepairAllDirectly = async () => {
    if (!confirm(t("Voulez-vous lancer la remise en ordre automatique de tous les commerces (Genesis Shop, Wake Up Restaurant, Catalina, Happy Bora, et purge des comptes résiduels) ?", "Do you want to run automatic cleanup and repair for all stores (Genesis Shop, Wake Up Restaurant, Catalina, Happy Bora, and purge residual accounts)?"))) return;
    setIsRefreshing(true);
    try {
      const res = await adminFetch("/api/v1/admin/tenants/repair-all", { method: "POST" });
      if (res.success) {
        showToast(t("Tous les commerces et membres du personnel ont été remis en ordre avec succès !", "All stores and staff members have been successfully repaired!"));
        loadTenants();
      } else {
        alert(res.error || t("Erreur lors de la réparation", "Error during repair"));
      }
    } finally {
      setIsRefreshing(false);
    }
  };


  // Actions
  const handleOpenAddModal = () => {
    setFormName("");
    setFormOwnerName("");
    setFormPhone("+243 ");
    setFormCurrency("CDF");
    setFormPlan("PRO");
    setFormAddress("");
    setFormBusinessType("");
    setFormPinCode("1234");
    setIsAddTenantModalOpen(true);
  };

  const handleOpenEditModal = (ten: TenantWithDetails) => {
    setSelectedTenant(ten);
    setFormName(ten.name);
    setFormPhone(ten.phone || "");
    setFormCurrency(ten.currency);
    setFormPlan(ten.plan);
    setFormBusinessType(ten.businessType || ten.stores?.[0]?.businessType || "");
    setIsEditTenantModalOpen(true);
  };

  const handleCreateTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formOwnerName.trim()) return;

    setIsSubmitting(true);
    const res = await adminFetch("/api/v1/admin/tenants", {
      method: "POST",
      body: JSON.stringify({
        name: formName.trim(),
        ownerName: formOwnerName.trim(),
        phone: formPhone.trim(),
        currency: formCurrency,
        plan: formPlan,
        businessType: formBusinessType.trim(),
        address: formAddress.trim(),
        pinCode: formPinCode.trim() || "1234",
      }),
    });
    setIsSubmitting(false);

    if (res.success) {
      setIsAddTenantModalOpen(false);
      showToast(res.message || t(`Boutique "${formName}" enregistrée dans Supabase.`, `Store "${formName}" registered in Supabase.`));
      loadTenants();
    } else {
      alert(res.error || t("Erreur lors de la création", "Error creating store"));
    }
  };

  const handleEditTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant || !formName.trim()) return;

    setIsSubmitting(true);
    const res = await adminFetch("/api/v1/admin/tenants", {
      method: "PUT",
      body: JSON.stringify({
        id: selectedTenant.id,
        name: formName.trim(),
        phone: formPhone.trim(),
        currency: formCurrency,
        businessType: formBusinessType.trim(),
      }),
    });
    setIsSubmitting(false);

    if (res.success) {
      setIsEditTenantModalOpen(false);
      showToast(t(`Boutique "${formName}" mise à jour dans Supabase.`, `Store "${formName}" updated in Supabase.`));
      loadTenants();
    } else {
      alert(res.error || t("Erreur lors de la mise à jour", "Error updating store"));
    }
  };

  const handleOpenChangePlanModal = (ten: TenantWithDetails) => {
    setSelectedTenant(ten);
    const initialPlan = ten.plan === "FREE" ? "PRO" : ten.plan;
    setNewPlanChoice(initialPlan);
    const isFree = ten.plan === "FREE";
    setIsFreeActivation(isFree);
    setPlanMonths(1);
    const priceInfo = getPlanPriceInfo(initialPlan, ten.currency);
    setPlanAmount(priceInfo.amount);
    setPaymentMethod("CASH");
    setReceiptRef("");
    setFreeReason(t("Activation promotionnelle / gracieuse", "Promotional / complimentary activation"));
    setIsChangePlanModalOpen(true);
  };

  const handlePlanChangeSelect = (plan: SubscriptionPlan) => {
    setNewPlanChoice(plan);
    if (!selectedTenant) return;
    if (plan === "FREE") {
      setIsFreeActivation(true);
      setPlanAmount(0);
    } else {
      const priceInfo = getPlanPriceInfo(plan, selectedTenant.currency);
      setPlanAmount(priceInfo.amount * planMonths);
    }
  };

  const handleMonthsChange = (months: number) => {
    setPlanMonths(months);
    if (!selectedTenant) return;
    if (!isFreeActivation && newPlanChoice !== "FREE") {
      const priceInfo = getPlanPriceInfo(newPlanChoice, selectedTenant.currency);
      setPlanAmount(priceInfo.amount * months);
    }
  };

  const handleFreeToggle = (free: boolean) => {
    setIsFreeActivation(free);
    if (!selectedTenant) return;
    if (free) {
      setPlanAmount(0);
    } else {
      const priceInfo = getPlanPriceInfo(newPlanChoice, selectedTenant.currency);
      setPlanAmount(priceInfo.amount * planMonths);
    }
  };

  const handleChangePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;

    setIsSubmitting(true);
    const res = await adminFetch("/api/v1/admin/tenants", {
      method: "PUT",
      body: JSON.stringify({
        id: selectedTenant.id,
        plan: newPlanChoice,
        durationMonths: planMonths,
        amount: isFreeActivation ? 0 : Number(planAmount) || 0,
        isFree: isFreeActivation,
        currency: selectedTenant.currency,
        paymentMethod: isFreeActivation ? "CASH" : paymentMethod,
        transactionId: receiptRef.trim() || undefined,
        notes: isFreeActivation ? freeReason : `Règlement manuel hors PawaPay (${planMonths} mois)`,
      }),
    });
    setIsSubmitting(false);

    if (res.success) {
      setIsChangePlanModalOpen(false);
      showToast(
        res.message ||
          t(
            `Plan de "${selectedTenant.name}" mis à jour vers ${newPlanChoice} avec facture générée.`,
            `Plan for "${selectedTenant.name}" updated to ${newPlanChoice} with invoice generated.`
          )
      );
      loadTenants();
    } else {
      alert(res.error || t("Erreur lors de la mise à jour du plan", "Error updating plan"));
    }
  };

  const handleOpenSidebar = (ten: TenantWithDetails) => {
    setSidebarTenant(ten);
    setIsSidebarOpen(true);
  };

  const handleToggleStatus = async (ten: TenantWithDetails) => {
    if (ten.isActive) {
      // Suspending -> Requires Super Admin password confirmation modal
      setSecurityModal({
        isOpen: true,
        actionType: "SUSPEND",
        tenant: ten,
      });
      return;
    }

    // Activating -> direct activation
    const res = await adminFetch("/api/v1/admin/tenants", {
      method: "PUT",
      body: JSON.stringify({
        id: ten.id,
        isActive: true,
      }),
    });

    if (res.success) {
      showToast(t(`Boutique "${ten.name}" activée avec succès.`, `Store "${ten.name}" activated successfully.`));
      setSidebarTenant((prev) => (prev && prev.id === ten.id ? { ...prev, isActive: true } : prev));
      loadTenants();
    } else {
      alert(res.error || t("Erreur lors de l'activation", "Error activating store"));
    }
  };

  const handleCleanTenantData = (ten: TenantWithDetails) => {
    setSecurityModal({
      isOpen: true,
      actionType: "CLEAN",
      tenant: ten,
    });
  };

  const handleDeleteTenant = (ten: TenantWithDetails) => {
    setSecurityModal({
      isOpen: true,
      actionType: "DELETE",
      tenant: ten,
    });
  };

  const handleExecuteSecurityAction = async (adminPassword: string) => {
    const ten = securityModal.tenant;
    if (!ten) return;

    setIsSecurityProcessing(true);
    try {
      if (securityModal.actionType === "DELETE") {
        const res = await adminFetch(
          `/api/v1/admin/tenants?id=${encodeURIComponent(ten.id)}`,
          {
            method: "DELETE",
            headers: { "x-admin-password": adminPassword },
          }
        );
        if (res.success) {
          showToast(res.message || t(`Boutique "${ten.name}" supprimée de Supabase.`, `Store "${ten.name}" deleted from Supabase.`));
          setIsSidebarOpen(false);
          loadTenants();
        } else {
          alert(res.error || t("Erreur lors de la suppression", "Error deleting store"));
        }
      } else if (securityModal.actionType === "CLEAN") {
        const res = await adminFetch(`/api/v1/admin/tenants/clean`, {
          method: "POST",
          body: JSON.stringify({
            tenantId: ten.id,
            adminPassword,
          }),
        });
        if (res.success) {
          showToast(res.message || t(`Données de "${ten.name}" nettoyées avec succès.`, `Data for "${ten.name}" cleaned successfully.`));
          loadTenants();
        } else {
          alert(res.error || t("Erreur lors du nettoyage des données", "Error cleaning data"));
        }
      } else if (securityModal.actionType === "SUSPEND") {
        const res = await adminFetch("/api/v1/admin/tenants", {
          method: "PUT",
          body: JSON.stringify({
            id: ten.id,
            isActive: false,
            adminPassword,
          }),
        });
        if (res.success) {
          showToast(t(`Boutique "${ten.name}" suspendue avec succès.`, `Store "${ten.name}" suspended successfully.`));
          setSidebarTenant((prev) => (prev && prev.id === ten.id ? { ...prev, isActive: false } : prev));
          loadTenants();
        } else {
          alert(res.error || t("Erreur lors de la suspension", "Error suspending store"));
        }
      }
    } finally {
      setIsSecurityProcessing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-2xl text-xs font-bold shadow-2xl flex items-center gap-2 animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-emerald-200" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header */}
      <div className="bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 text-xs font-bold mb-2">
            <Database className="w-3.5 h-3.5" />
            <span>{t("Table `tenants` Supabase PostgreSQL", "Supabase PostgreSQL `tenants` Table")}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            {t("Gestion des Boutiques & Commerces", "Stores & Businesses Management")} ({tenants.length})
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {t("Création, configuration des devises, attribution des plans et contrôle des accès.", "Creation, currency configuration, plan assignment, and access control.")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {duplicateGroups.length > 0 && (
            <button
              onClick={() => handleOpenDeduplicateModal(duplicateGroups[0])}
              className="py-2.5 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition-all touch-press animate-pulse"
              title={t("Résoudre les doublons détectés", "Resolve detected duplicates")}
            >
              <AlertTriangle className="w-4 h-4 text-slate-950" />
              <span>{duplicateGroups.length} {t("Doublon(s) Détecté(s)", "Duplicate(s) Detected")}</span>
            </button>
          )}

          <button
            onClick={handleRepairAllDirectly}
            disabled={isRefreshing}
            className="py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-emerald-600/20 transition-all touch-press"
            title={t("Remettre en ordre tous les commerces (Genesis, Wake Up, Catalina, Happy Bora)", "Repair all businesses (Genesis, Wake Up, Catalina, Happy Bora)")}
          >
            <Sparkles className="w-4 h-4 text-emerald-200" />
            <span>{t("Remettre en Ordre", "Repair All")}</span>
          </button>

          <button
            onClick={() => {
              setIsRefreshing(true);
              loadTenants();
            }}
            disabled={isRefreshing}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors border border-slate-700"
            title={t("Rafraîchir les données", "Refresh data")}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin text-blue-400" : ""}`} />
          </button>

          <button
            onClick={handleOpenAddModal}
            className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-blue-600/30 transition-all touch-press"
          >
            <Plus className="w-4 h-4" />
            <span>{t("Nouvelle Boutique", "New Store")}</span>
          </button>
        </div>
      </div>

      {/* Duplicate Alert Banner */}
      {duplicateGroups.length > 0 && (
        <div className="p-4 sm:p-5 rounded-3xl bg-amber-500/10 border-2 border-amber-500/30 text-xs space-y-3 shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h4 className="font-black text-amber-300 text-sm">
                  {t("Doublon Détecté :", "Duplicate Detected:")} {duplicateGroups.map((g) => `"${g.name}" (${g.totalCount} ${t("boutiques", "stores")})`).join(", ")}
                </h4>
                <p className="text-slate-300 text-xs mt-0.5">
                  {t("Une boutique active avec des articles et ventes réelles existe en double avec un compte clone vide. Cliquez ci-dessous pour fusionner et nettoyer en 1 clic.", "An active store with real items and sales has a duplicate empty clone account. Click below to merge and clean up in 1 click.")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {duplicateGroups.map((group) => (
                <button
                  key={group.normalizedName}
                  type="button"
                  onClick={() => handleOpenDeduplicateModal(group)}
                  className="py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition-all touch-press"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t("Fusionner & Nettoyer", "Merge & Clean")} "{group.name}"</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-slate-900 rounded-2xl p-3 sm:p-4 border border-slate-800 flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t("Rechercher par nom, téléphone, slug...", "Search by name, phone, slug...")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700/80 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto">
          {/* Plan Filter */}
          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="bg-slate-800 border border-slate-700 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{t("Tous les Plans", "All Plans")}</option>
            <option value="FREE">{t("FREE (Gratuit)", "FREE")}</option>
            <option value="BASIC">BASIC</option>
            <option value="PRO">PRO</option>
            <option value="BUSINESS">BUSINESS</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-800 border border-slate-700 text-slate-300 text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{t("Tous les Statuts", "All Statuses")}</option>
            <option value="ACTIVE">{t("Actives Uniquement", "Active Only")}</option>
            <option value="SUSPENDED">{t("Suspendues", "Suspended")}</option>
          </select>
        </div>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="text-center py-12">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-400 font-mono">{t("Chargement des boutiques depuis Supabase...", "Loading stores from Supabase...")}</p>
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
          <button onClick={loadTenants} className="font-bold underline hover:text-white">
            {t("Réessayer", "Retry")}
          </button>
        </div>
      )}

      {/* Tenants Cards / Grid */}
      {!isLoading && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedTenants.map((ten) => {
              const storesCount = ten.stores?.length || 0;
              const usersCount = ten.users?.length || 0;
              const productsCount = ten._count?.products || 0;
              const salesCount = ten._count?.sales || 0;
              const mainOwner = ten.users?.find((u) => u.role === "OWNER")?.name || ten.stores?.[0]?.ownerName || t("Gérant", "Manager");

              return (
                <div
                  key={ten.id}
                  className={`bg-slate-900 rounded-3xl p-5 border transition-all flex flex-col justify-between ${
                    ten.isActive ? "border-slate-800 hover:border-slate-700" : "border-rose-900/40 bg-rose-950/10"
                  }`}
                >
                  <div>
                    {/* Top Bar inside Card */}
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleOpenSidebar(ten)}
                          className="text-left group flex items-center gap-1.5 transition-colors focus:outline-none w-full"
                          title={t("Cliquer pour ouvrir la fiche détaillée", "Click to open detailed view")}
                        >
                          <h3 className="font-black text-white text-base truncate group-hover:text-blue-400 transition-colors">
                            {ten.name}
                          </h3>
                          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </button>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-[10px] text-slate-400 font-mono truncate">
                            ID: {ten.id.slice(0, 13)}...
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider flex items-center gap-1 ${
                              ten.isActive
                                ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${ten.isActive ? "bg-emerald-400" : "bg-rose-400"}`} />
                            {ten.isActive ? t("Actif", "Active") : t("Suspendu", "Suspended")}
                          </span>
                        </div>
                      </div>

                      {/* Plan Badge */}
                      <span
                        className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border shrink-0 ${
                          ten.plan === "BUSINESS"
                            ? "bg-purple-500/20 text-purple-300 border-purple-500/40"
                            : ten.plan === "PRO"
                            ? "bg-blue-500/20 text-blue-300 border-blue-500/40"
                            : ten.plan === "BASIC"
                            ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                            : "bg-slate-800 text-slate-400 border-slate-700"
                        }`}
                      >
                        {ten.plan}
                      </span>
                    </div>

                    {/* Store Meta Info */}
                    <div className="space-y-1.5 text-xs text-slate-400 mb-4">
                      <div className="flex items-center gap-2">
                        <UserIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate text-slate-300 font-medium">{mainOwner}</span>
                      </div>
                      {ten.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span className="font-mono text-slate-300">{ten.phone}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>{t("Inscrit le", "Registered on")} {new Date(ten.createdAt).toLocaleDateString(isEn ? "en-US" : "fr-FR")}</span>
                      </div>
                    </div>

                    {/* Multi-Stores Network Badges */}
                    {ten.stores && ten.stores.length > 1 && (
                      <div className="mb-4 p-2.5 bg-slate-800/90 rounded-2xl border border-blue-500/30 text-xs space-y-1.5">
                        <div className="flex items-center justify-between text-blue-400 font-bold text-[11px]">
                          <span className="flex items-center gap-1.5">
                            <StoreIcon className="w-3.5 h-3.5" />
                            <span>{t("Réseau Multi-Boutiques", "Multi-Store Network")} ({ten.stores.length})</span>
                          </span>
                          <span className="text-[10px] bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded font-mono font-bold">
                            {t("Même Propriétaire", "Same Owner")}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {ten.stores.map((st) => (
                            <span
                              key={st.id}
                              className="px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 font-medium text-[10px] flex items-center gap-1"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              <span>{st.name}</span>
                              {st.ownerName && st.ownerName !== mainOwner && (
                                <span className="text-slate-400 text-[9px]">({st.ownerName})</span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Metrics Grid */}
                    <div className="grid grid-cols-4 gap-1.5 bg-slate-800/60 p-2.5 rounded-2xl border border-slate-800/80 mb-4 text-center">
                      <div>
                        <span className="block text-[9px] uppercase font-bold text-slate-400 font-mono">{t("Dépôts", "Stores")}</span>
                        <span className="text-xs font-black text-white">{storesCount}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] uppercase font-bold text-slate-400 font-mono">{t("Staff", "Staff")}</span>
                        <span className="text-xs font-black text-white">{usersCount}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] uppercase font-bold text-slate-400 font-mono">{t("Articles", "Items")}</span>
                        <span className="text-xs font-black text-white">{productsCount}</span>
                      </div>
                      <div>
                        <span className="block text-[9px] uppercase font-bold text-slate-400 font-mono">{t("Ventes", "Sales")}</span>
                        <span className="text-xs font-black text-emerald-400">{salesCount}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Bar */}
                  <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleOpenChangePlanModal(ten)}
                        className="px-2.5 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-xs font-bold transition-all flex items-center gap-1"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                        <span>{t("Abonnement", "Subscription")}</span>
                      </button>

                      <button
                        onClick={() => handleToggleStatus(ten)}
                        className={`px-2 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                          ten.isActive
                            ? "bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20"
                            : "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20"
                        }`}
                        title={ten.isActive ? t("Suspendre l'accès", "Suspend access") : t("Réactiver le commerce", "Reactivate business")}
                      >
                        {ten.isActive ? t("Suspendre", "Suspend") : t("Activer", "Activate")}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {ten.phone && (
                        <a
                          href={`https://wa.me/${ten.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                            `Bonjour ${
                              ten.users?.find((u) => u.role === "OWNER")?.name || ten.name
                            }, nous vous confirmons que votre commerce "${ten.name}" a été activé avec succès sur Kuettu Global POS ! 🎉\n\nVous pouvez dès maintenant vous connecter à votre caisse sur https://globalpos.app/auth/login avec votre numéro (${ten.phone}) et votre code PIN.\n\nNotre équipe reste à votre entière écoute.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 transition-colors"
                          title={t("Notifier le gérant par WhatsApp", "Notify manager via WhatsApp")}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      )}

                      <button
                        onClick={() => handleCleanTenantData(ten)}
                        className="p-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 transition-colors"
                        title={t("Nettoyer / Purger toutes les données (ventes, articles, clients)", "Clean / Purge all data (sales, items, customers)")}
                      >
                        <Eraser className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleOpenEditModal(ten)}
                        className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
                        title={t("Modifier la boutique", "Edit store")}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => handleDeleteTenant(ten)}
                        className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors"
                        title={t("Supprimer définitivement", "Permanently delete")}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationControl
            currentPage={currentPage}
            pageSize={pageSize}
            totalItems={filteredTenants.length}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        </>
      )}

      {/* Modal: Add Boutique */}
      {isAddTenantModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Building className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-white text-base">{t("Enregistrer une Nouvelle Boutique", "Register a New Store")}</h3>
              </div>
              <button
                onClick={() => setIsAddTenantModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTenantSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  {t("Nom du Commerce / Boutique *", "Business / Store Name *")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={t("Ex: Alimentation Générale Victoire", "Ex: Victoire General Store")}
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {t("Nom du Propriétaire / Gérant *", "Owner / Manager Name *")}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Dieudonné Kasongo"
                    value={formOwnerName}
                    onChange={(e) => setFormOwnerName(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    {t("Téléphone (Mobile Money) *", "Phone (Mobile Money) *")}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+243 81 000 00 00"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">{t("Devise Principale", "Primary Currency")}</label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="CDF">{t("Franc Congolais (CDF)", "Congolese Franc (CDF)")}</option>
                    <option value="USD">{t("Dollar Américain (USD $)", "US Dollar (USD $)")}</option>
                    <option value="XOF">{t("Franc CFA (XOF)", "CFA Franc (XOF)")}</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">{t("Forfait Initial", "Initial Plan")}</label>
                  <select
                    value={formPlan}
                    onChange={(e) => setFormPlan(e.target.value as SubscriptionPlan)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="FREE">{t("Gratuit (Découverte)", "Free (Discovery)")}</option>
                    <option value="BASIC">{t("Basique", "Basic")}</option>
                    <option value="PRO">{t("PRO (Recommandé)", "PRO (Recommended)")}</option>
                    <option value="BUSINESS">{t("BUSINESS (Multi-Caisses)", "BUSINESS (Multi-Registers)")}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">{t("Activité / Secteur", "Business / Sector")}</label>
                <input
                  type="text"
                  placeholder={t("Ex: Pharmacie, Quincaillerie, Supermarché, Restaurant...", "Ex: Pharmacy, Hardware, Supermarket, Restaurant...")}
                  value={formBusinessType}
                  onChange={(e) => setFormBusinessType(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">{t("Adresse Physique", "Physical Address")}</label>
                <input
                  type="text"
                  placeholder="Ex: Av. Victoire, Matonge, Kinshasa"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">
                  {t("Code PIN Caisse par défaut (4 chiffres)", "Default POS PIN Code (4 digits)")}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  value={formPinCode}
                  onChange={(e) => setFormPinCode(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono tracking-widest text-center focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddTenantModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition-colors"
                >
                  {t("Annuler", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white shadow-lg shadow-blue-600/30 transition-all"
                >
                  {isSubmitting ? t("Création en cours...", "Creating...") : t("Créer dans Supabase", "Create in Supabase")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Boutique */}
      {isEditTenantModalOpen && selectedTenant && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-bold text-white text-base">{t("Modifier", "Edit")} {selectedTenant.name}</h3>
              <button
                onClick={() => setIsEditTenantModalOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditTenantSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">{t("Nom", "Name")}</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">{t("Téléphone", "Phone")}</label>
                <input
                  type="text"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">{t("Activité / Secteur", "Business / Sector")}</label>
                <input
                  type="text"
                  placeholder={t("Ex: Pharmacie, Quincaillerie, Plastiques...", "Ex: Pharmacy, Hardware, Plastics...")}
                  value={formBusinessType}
                  onChange={(e) => setFormBusinessType(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">{t("Devise", "Currency")}</label>
                <select
                  value={formCurrency}
                  onChange={(e) => setFormCurrency(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="CDF">{t("Franc Congolais (CDF)", "Congolese Franc (CDF)")}</option>
                  <option value="USD">{t("Dollar Américain (USD $)", "US Dollar (USD $)")}</option>
                  <option value="XOF">{t("Franc CFA (XOF)", "CFA Franc (XOF)")}</option>
                </select>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditTenantModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300"
                >
                  {t("Annuler", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white"
                >
                  {isSubmitting ? t("Enregistrement...", "Saving...") : t("Sauvegarder", "Save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Change Plan & Generate Invoice */}
      {isChangePlanModalOpen && selectedTenant && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl space-y-5 my-8 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-800">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[11px] font-bold">
                  <Sparkles className="w-3 h-3 text-blue-400" />
                  <span>{t("Activation Manuelle & Facturation", "Manual Activation & Billing")}</span>
                </div>
                <h3 className="font-black text-white text-lg sm:text-xl">
                  {t("Modifier le Forfait :", "Change Plan:")} {selectedTenant.name}
                </h3>
                <p className="text-xs text-slate-400">
                  {t("Devise du commerce :", "Store currency:")} <b className="text-white">{selectedTenant.currency}</b> • {t("Forfait actuel :", "Current plan:")} <b className="text-blue-400">{selectedTenant.plan}</b>
                </p>
              </div>
              <button
                onClick={() => setIsChangePlanModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-xl hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleChangePlanSubmit} className="space-y-4">
              {/* 1. PLAN SELECTION */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-2">
                  {t("1. Sélectionner le Forfait", "1. Select Plan")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: "FREE", name: t("Découverte", "Discovery"), desc: t("Gratuit • Quota limité", "Free • Limited quota") },
                    { key: "BASIC", name: "Basic", desc: t("1 Caisse • Standard", "1 Register • Standard") },
                    { key: "PRO", name: "PRO", desc: t("Multi-caisses • Mobile Money", "Multi-register • Mobile Money") },
                    { key: "BUSINESS", name: "BUSINESS", desc: t("Multi-dépôts • Réseau", "Multi-warehouse • Network") },
                  ].map((item) => {
                    const isSelected = newPlanChoice === item.key;
                    const price = getPlanPriceInfo(item.key as SubscriptionPlan, selectedTenant.currency);
                    return (
                      <button
                        type="button"
                        key={item.key}
                        onClick={() => handlePlanChangeSelect(item.key as SubscriptionPlan)}
                        className={`p-3 rounded-2xl border text-left transition-all relative ${
                          isSelected
                            ? "border-blue-500 bg-blue-500/15 text-white ring-2 ring-blue-500/30"
                            : "border-slate-800 bg-slate-800/40 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-black text-xs">{item.name}</span>
                          {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {price.rawPriceStr}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. ACTIVATION TYPE (PAYANT VS GRATUIT) */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-2">
                  {t("2. Type d'Activation", "2. Activation Type")}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleFreeToggle(false)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all ${
                      !isFreeActivation
                        ? "bg-emerald-500/20 border-emerald-500 text-emerald-300 ring-2 ring-emerald-500/20"
                        : "bg-slate-800/60 border-slate-700 text-slate-400 hover:bg-slate-800"
                    }`}
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>{t("Payant (Perçu)", "Paid (Collected)")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleFreeToggle(true)}
                    className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-all ${
                      isFreeActivation
                        ? "bg-amber-500/20 border-amber-500 text-amber-300 ring-2 ring-amber-500/20"
                        : "bg-slate-800/60 border-slate-700 text-slate-400 hover:bg-slate-800"
                    }`}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    <span>{t("Offert / Gratuit", "Complimentary / Free")}</span>
                  </button>
                </div>
              </div>

              {/* 3. DURATION (MONTHS) */}
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5 flex items-center justify-between">
                  <span>{t("3. Durée de l'Abonnement (Nombre de mois)", "3. Subscription Duration (Months)")}</span>
                  <span className="text-blue-400 font-bold font-mono">{planMonths} {t("mois", "mo")}</span>
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 6, 12].map((m) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => handleMonthsChange(m)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
                        planMonths === m
                          ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                          : "bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white border border-slate-700/60"
                      }`}
                    >
                      {m === 12 ? t("1 an (12m)", "1 yr (12m)") : `${m}m`}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. DETAILS ACCORDING TO FREE OR PAID */}
              {!isFreeActivation ? (
                <div className="space-y-3 p-3.5 rounded-2xl bg-slate-800/40 border border-slate-700/60">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        {t("Montant Total Perçu", "Total Amount Collected")} ({selectedTenant.currency})
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={planAmount}
                        onChange={(e) => setPlanAmount(Number(e.target.value) || 0)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono font-bold focus:outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        {t("Mode de Règlement Perçu", "Payment Method")}
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                      >
                        <option value="CASH">{t("Espèces (Cash en mains)", "Cash")}</option>
                        <option value="MPESA">{t("M-Pesa Direct (Hors PawaPay)", "M-Pesa Direct (Outside PawaPay)")}</option>
                        <option value="AIRTEL_MONEY">Airtel Money Direct</option>
                        <option value="ORANGE_MONEY">Orange Money Direct</option>
                        <option value="AFRIMONEY">AfriMoney Direct</option>
                        <option value="WAVE">Wave Direct</option>
                        <option value="MTN_MOMO">MTN MoMo Direct</option>
                        <option value="CARD">{t("Virement bancaire / Carte", "Bank transfer / Card")}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">
                      {t("N° Reçu / Réf. Transaction (Optionnel)", "Receipt # / Transaction Ref (Optional)")}
                    </label>
                    <input
                      type="text"
                      placeholder={t("Ex: BORD-2026-08 / Reçu Espèces #892", "Ex: BORD-2026-08 / Cash Receipt #892")}
                      value={receiptRef}
                      onChange={(e) => setReceiptRef(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 font-mono"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-200 text-xs">
                  <div className="flex items-center gap-2 font-bold">
                    <Gift className="w-4 h-4 text-amber-400" />
                    <span>{t("Activation Gracieuse / Offerte", "Complimentary / Free Activation")} (0 {selectedTenant.currency})</span>
                  </div>
                  <div>
                    <label className="text-[11px] text-amber-300 font-semibold block mb-1">
                      {t("Motif de l'offre", "Offer reason")}
                    </label>
                    <input
                      type="text"
                      value={freeReason}
                      onChange={(e) => setFreeReason(e.target.value)}
                      placeholder={t("Ex: Partenariat, Essai prolongé, Geste commercial", "Ex: Partnership, Extended trial, Commercial gesture")}
                      className="w-full bg-slate-900 border border-amber-500/30 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              )}

              {/* 5. SUMMARY BOX & CALCULATED EXPIRATION */}
              {(() => {
                const now = new Date();
                const expiry = new Date(now);
                expiry.setMonth(expiry.getMonth() + planMonths);
                const formattedExpiry = expiry.toLocaleDateString(isEn ? "en-US" : "fr-FR", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                });

                return (
                  <div className="p-3.5 rounded-2xl bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">{t("Date d'échéance calculée :", "Calculated expiration date:")}</span>
                      <span className="font-mono font-bold text-emerald-400 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{formattedExpiry}</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">{t("Montant total facturé :", "Total billed amount:")}</span>
                      <span className="font-mono font-extrabold text-white text-sm">
                        {isFreeActivation ? (
                          <span className="text-amber-400">0 {selectedTenant.currency} ({t("Offert", "Free")})</span>
                        ) : (
                          `${Number(planAmount).toLocaleString(isEn ? "en-US" : "fr-FR")} ${selectedTenant.currency}`
                        )}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 flex items-center gap-1.5 text-[10px] text-slate-400">
                      <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>
                        {t("Une facture officielle d'abonnement sera générée et consultable par la boutique dans son espace Forfait.", "An official subscription invoice will be generated and viewable by the store in its Plan section.")}
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* Form Action Buttons */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsChangePlanModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition-colors"
                >
                  {t("Annuler", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white shadow-lg shadow-blue-600/30 flex items-center gap-2 transition-all touch-press"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>{t("Enregistrement & Facturation...", "Saving & Billing...")}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t("Valider & Générer la Facture", "Validate & Generate Invoice")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. RETRACTABLE RIGHT SIDEBAR (TENANT DETAILS DRAWER) */}
      <TenantDetailsSidebar
        tenant={sidebarTenant}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onEdit={(ten) => {
          setIsSidebarOpen(false);
          handleOpenEditModal(ten);
        }}
        onChangePlan={(ten) => {
          setIsSidebarOpen(false);
          handleOpenChangePlanModal(ten);
        }}
        onToggleStatus={(ten) => {
          handleToggleStatus(ten);
        }}
      />

      {/* 5. SUPER ADMIN PASSWORD CONFIRMATION MODAL */}
      <AdminPasswordConfirmModal
        isOpen={securityModal.isOpen}
        actionType={securityModal.actionType}
        tenantName={securityModal.tenant?.name || t("Boutique", "Store")}
        onClose={() => setSecurityModal((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleExecuteSecurityAction}
        isProcessing={isSecurityProcessing}
      />

      {/* 6. DEDUPLICATION & MERGE MODAL */}
      {isDeduplicateModalOpen && selectedDupGroup && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-7 max-w-xl w-full shadow-2xl space-y-5 my-8 animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between pb-3 border-b border-slate-800">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t("Résolution & Fusion des Doublons", "Duplicate Resolution & Merge")}</span>
                </div>
                <h3 className="font-black text-white text-lg">
                  {t("Fusionner les comptes :", "Merge accounts:")} {selectedDupGroup.name}
                </h3>
              </div>
              <button
                onClick={() => setIsDeduplicateModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-xl hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {t("Le système va conserver la boutique principale active (avec ses articles, ventes et dépôts) et y rattacher les utilisateurs avant de supprimer le compte doublon vide.", "The system will keep the active primary store (with its items, sales, and warehouses) and attach users to it before deleting the empty duplicate account.")}
            </p>

            {/* Comparison Cards */}
            <div className="space-y-3">
              {/* Primary Candidate */}
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="font-black text-xs text-emerald-300 uppercase tracking-wider">
                      {t("Compte Principal à Conserver", "Primary Account to Keep")}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                    {t("Plan", "Plan")} {selectedDupGroup.primary.plan}
                  </span>
                </div>

                <div className="text-xs text-white font-bold flex items-center justify-between">
                  <span>{selectedDupGroup.primary.name}</span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    ID: {selectedDupGroup.primary.id.slice(0, 13)}...
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 bg-slate-950/60 p-2 rounded-xl text-center text-[10px] font-mono">
                  <div>
                    <span className="text-slate-400 block text-[9px]">{t("DÉPÔTS", "STORES")}</span>
                    <span className="font-bold text-white">{selectedDupGroup.primary.stores?.length || 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px]">{t("STAFF", "STAFF")}</span>
                    <span className="font-bold text-white">{selectedDupGroup.primary.users?.length || 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px]">{t("ARTICLES", "ITEMS")}</span>
                    <span className="font-bold text-white">{selectedDupGroup.primary._count?.products || 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[9px]">{t("VENTES", "SALES")}</span>
                    <span className="font-bold text-emerald-400">{selectedDupGroup.primary._count?.sales || 0}</span>
                  </div>
                </div>

                <div className="text-[11px] text-slate-400">
                  {t("Gérant :", "Manager:")} <b className="text-slate-200">{selectedDupGroup.primary.users?.find((u) => u.role === "OWNER")?.name || selectedDupGroup.primary.name}</b> • {t("Tél :", "Phone:")} {selectedDupGroup.primary.phone || "N/A"}
                </div>
              </div>

              {/* Duplicates to Merge */}
              {selectedDupGroup.duplicates.map((dup) => (
                <div key={dup.id} className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Trash2 className="w-4 h-4 text-rose-400" />
                      <span className="font-black text-xs text-rose-300 uppercase tracking-wider">
                        {t("Compte Doublon à Fusionner & Supprimer", "Duplicate Account to Merge & Delete")}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 font-bold">
                      {t("Plan", "Plan")} {dup.plan}
                    </span>
                  </div>

                  <div className="text-xs text-white font-bold flex items-center justify-between">
                    <span>{dup.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      ID: {dup.id.slice(0, 13)}...
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 bg-slate-950/60 p-2 rounded-xl text-center text-[10px] font-mono">
                    <div>
                      <span className="text-slate-400 block text-[9px]">{t("DÉPÔTS", "STORES")}</span>
                      <span className="font-bold text-white">{dup.stores?.length || 0}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px]">{t("STAFF", "STAFF")}</span>
                      <span className="font-bold text-white">{dup.users?.length || 0}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px]">{t("ARTICLES", "ITEMS")}</span>
                      <span className="font-bold text-white">{dup._count?.products || 0}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px]">{t("VENTES", "SALES")}</span>
                      <span className="font-bold text-white">{dup._count?.sales || 0}</span>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-400">
                    {t("Gérant :", "Manager:")} <b className="text-slate-200">{dup.users?.find((u) => u.role === "OWNER")?.name || dup.name}</b> • {t("Tél :", "Phone:")} {dup.phone || "N/A"}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeduplicateModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 transition-colors"
              >
                {t("Annuler", "Cancel")}
              </button>
              <button
                type="button"
                onClick={handleMergeDuplicatesSubmit}
                disabled={isMergingDuplicates}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-xs font-bold text-white shadow-lg shadow-blue-600/30 flex items-center gap-2 transition-all touch-press"
              >
                {isMergingDuplicates ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>{t("Fusion en cours...", "Merging...")}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t("Fusionner & Supprimer le Doublon", "Merge & Delete Duplicate")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
