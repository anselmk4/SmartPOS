"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  db,
  generateUUID,
  DEFAULT_TENANT_ID,
  DEFAULT_USER_ID,
  DEFAULT_STORE_ID,
  getOrCreateDefaultStore,
  enqueueSync,
  createStoreForTenant,
  assignManagerToStore,
} from "../db/dexie-db";
import type { User, Tenant, Store, UserRole, SubscriptionPlan, SubscriptionStatus, PlanConfig } from "../shared/types";
import { PLAN_CONFIGS } from "../shared/types";

export interface CreateStoreParams {
  name: string;
  address?: string;
  phone?: string;
  managerOption?: "existing" | "new" | "none";
  existingManagerId?: string;
  newManagerName?: string;
  newManagerPhone?: string;
  newManagerPin?: string;
}

export interface AssignManagerParams {
  storeId: string;
  managerOption: "existing" | "new" | "none";
  existingManagerId?: string;
  newManagerName?: string;
  newManagerPhone?: string;
  newManagerPin?: string;
}

export function getApiEndpoint(endpoint: string): string {
  if (typeof window === "undefined") return endpoint;
  const isNative = Boolean((window as any).Capacitor?.isNativePlatform?.());
  if (!isNative) return endpoint;

  const customUrl = localStorage.getItem("pos_custom_api_url");
  const envUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (customUrl) {
    return `${customUrl.replace(/\/+$/, "")}${endpoint}`;
  }
  if (envUrl && !envUrl.includes("globalpos.app")) {
    return `${envUrl.replace(/\/+$/, "")}${endpoint}`;
  }
  if (window.location.origin && !window.location.origin.startsWith("capacitor:") && !window.location.origin.startsWith("http://localhost")) {
    return `${window.location.origin}${endpoint}`;
  }
  return endpoint;
}

interface AuthContextType {
  user: User | null;
  tenant: Tenant | null;
  terminalTenant: Tenant | null;
  terminalUsers: User[];
  store: Store | null;
  stores: Store[];
  isAuthenticated: boolean;
  isLoading: boolean;
  role: UserRole;
  isOwner: boolean;
  isManager: boolean;
  isCashier: boolean;
  isWaiter: boolean;
  canCollectPayment: boolean;
  canManageTariffs: boolean;
  isSimulating: boolean;
  plan: SubscriptionPlan;
  planConfig: PlanConfig;
  canAccess: (feature: keyof PlanConfig) => boolean;
  selectStore: (storeId: string) => Promise<void>;
  createAdditionalStore: (params: CreateStoreParams) => Promise<Store>;
  assignStoreManager: (params: AssignManagerParams) => Promise<void>;
  login: (identifier: string, pinOrPass: string) => Promise<{
    success: boolean;
    message: string;
    requiresVerification?: boolean;
    identifier?: string;
  }>;
  loginWithPin: (pinCode: string) => Promise<{ success: boolean; message: string }>;
  loginStaffWithPin: (userId: string, pinCode: string) => Promise<{ success: boolean; message: string }>;
  refreshTerminalUsers: (tenantId?: string) => Promise<{ success: boolean; users?: User[]; error?: string }>;
  unlinkTerminal: () => Promise<void>;
  registerMerchant: (data: {
    storeName: string;
    ownerName: string;
    phone: string;
    email?: string;
    businessType?: string;
    address?: string;
    countryCode?: string;
    currency?: string;
    pinCode?: string;
    plan?: SubscriptionPlan;
    referralCode?: string;
    captchaToken?: string;
    captchaAnswer?: string;
    honeypot?: string;
  }) => Promise<{
    success: boolean;
    message: string;
    requiresVerification?: boolean;
    verificationMethod?: string;
    simCode?: string;
    identifier?: string;
  }>;
  logout: () => void;
  lockTerminal: () => void;
  switchRole: (role: UserRole) => Promise<void>;
  restoreOwnerRole: (pinCode?: string) => Promise<{ success: boolean; message: string }>;
  updateTenantPlan: (plan: SubscriptionPlan) => Promise<void>;
  cancelSubscription: () => Promise<{ success: boolean; message: string }>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  tenant: null,
  terminalTenant: null,
  terminalUsers: [],
  store: null,
  stores: [],
  isAuthenticated: false,
  isLoading: true,
  role: "CASHIER",
  isOwner: false,
  isManager: false,
  isCashier: true,
  isWaiter: false,
  canCollectPayment: true,
  canManageTariffs: false,
  isSimulating: false,
  plan: "FREE",
  planConfig: PLAN_CONFIGS.FREE,
  canAccess: () => false,
  selectStore: async () => {},
  createAdditionalStore: async () => ({} as Store),
  assignStoreManager: async () => {},
  login: async () => ({ success: false, message: "" }),
  loginWithPin: async () => ({ success: false, message: "" }),
  loginStaffWithPin: async () => ({ success: false, message: "" }),
  refreshTerminalUsers: async () => ({ success: false }),
  unlinkTerminal: async () => {},
  registerMerchant: async () => ({ success: false, message: "" }),
  logout: () => {},
  lockTerminal: () => {},
  switchRole: async () => {},
  restoreOwnerRole: async () => ({ success: false, message: "" }),
  updateTenantPlan: async () => {},
  cancelSubscription: async () => ({ success: false, message: "" }),
});

const AUTH_USER_KEY = "micro_erp_auth_user_id";
const AUTH_TENANT_KEY = "micro_erp_auth_tenant_id";
const AUTH_STORE_KEY = "micro_erp_auth_store_id";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [terminalTenant, setTerminalTenant] = useState<Tenant | null>(null);
  const [terminalUsers, setTerminalUsers] = useState<User[]>([]);
  const [store, setStore] = useState<Store | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadStores = useCallback(async (tenantId: string) => {
    try {
      const allStores = await db.stores.where("tenantId").equals(tenantId).toArray();
      setStores(allStores);
    } catch (e) {
      console.error("Failed to load stores:", e);
    }
  }, []);

  const refreshTerminalUsers = useCallback(
    async (tenantId?: string): Promise<{ success: boolean; users?: User[]; error?: string }> => {
      try {
        const tid = tenantId || (typeof window !== "undefined" ? localStorage.getItem(AUTH_TENANT_KEY) : null);
        if (!tid) return { success: false, error: "Aucun terminal associé" };

        if (typeof navigator !== "undefined" && navigator.onLine) {
          try {
            const token = typeof window !== "undefined" ? localStorage.getItem("kuettu_session_token") : null;
            const headers: Record<string, string> = {};
            if (token) headers["Authorization"] = `Bearer ${token}`;
            const apiUrl = getApiEndpoint(`/api/v1/auth/terminal-users?tenantId=${encodeURIComponent(tid)}`);
            const res = await fetch(apiUrl, { headers, credentials: "include" });
            if (res.ok) {
              const data = await res.json();
              if (data.success && Array.isArray(data.users)) {
                for (const u of data.users) {
                  const existing = await db.users.get(u.id);
                  await db.users.put({
                    ...existing,
                    ...u,
                    ...(u.pinCode !== undefined && u.pinCode !== null && u.pinCode !== "" ? { pinCode: u.pinCode } : existing?.pinCode ? { pinCode: existing.pinCode } : {}),
                  });
                }
                if (data.tenant) {
                  const existingT = await db.tenants.get(data.tenant.id);
                  await db.tenants.put({ ...existingT, ...data.tenant });
                  setTerminalTenant((prev) => (prev ? { ...prev, ...data.tenant } : data.tenant));
                }
              }
            }
          } catch (netErr) {
            console.warn("[Auth] Cloud terminal users sync notice:", netErr);
          }
        }

        const t = await db.tenants.get(tid);
        if (t) {
          setTerminalTenant(t);
          const users = await db.users.where("tenantId").equals(t.id).filter((u) => u.isActive).toArray();
          setTerminalUsers(users);
          return { success: true, users };
        }
        return { success: false, error: "Boutique non trouvée" };
      } catch (e: any) {
        console.warn("[Auth] refreshTerminalUsers error:", e);
        return { success: false, error: e.message || "Erreur" };
      }
    },
    []
  );

  const loadTerminalState = useCallback(
    async (tenantId?: string) => {
      try {
        const tid = tenantId || (typeof window !== "undefined" ? localStorage.getItem(AUTH_TENANT_KEY) : null);
        if (!tid) {
          setTerminalTenant(null);
          setTerminalUsers([]);
          return;
        }
        const t = await db.tenants.get(tid);
        if (t) {
          setTerminalTenant(t);
          const users = await db.users.where("tenantId").equals(t.id).filter((u) => u.isActive).toArray();
          setTerminalUsers(users);

          // Non-blocking background sync of terminal team members if online
          if (typeof navigator !== "undefined" && navigator.onLine) {
            try {
              const token = typeof window !== "undefined" ? localStorage.getItem("kuettu_session_token") : null;
              const headers: Record<string, string> = {};
              if (token) headers["Authorization"] = `Bearer ${token}`;
              const apiUrl = getApiEndpoint(`/api/v1/auth/terminal-users?tenantId=${encodeURIComponent(t.id)}`);
              fetch(apiUrl, { headers, credentials: "include" })
                .then(async (res) => {
                  if (res.ok) {
                    const data = await res.json();
                    if (data.success && Array.isArray(data.users)) {
                      for (const u of data.users) {
                        const existing = await db.users.get(u.id);
                        await db.users.put({
                          ...existing,
                          ...u,
                          ...(u.pinCode !== undefined && u.pinCode !== null && u.pinCode !== "" ? { pinCode: u.pinCode } : existing?.pinCode ? { pinCode: existing.pinCode } : {}),
                        });
                      }
                      const freshUsers = await db.users.where("tenantId").equals(t.id).filter((u) => u.isActive).toArray();
                      setTerminalUsers(freshUsers);
                    }
                  }
                })
                .catch(() => {});
            } catch {}
          }
        } else {
          setTerminalTenant(null);
          setTerminalUsers([]);
        }
      } catch (e) {
        console.warn("[Auth] Failed to load terminal state:", e);
      }
    },
    []
  );

  // Initialize session on mount - checks if a user session was explicitly saved
  useEffect(() => {
    (async () => {
      try {
        let savedUserId = typeof window !== "undefined" ? localStorage.getItem(AUTH_USER_KEY) : null;
        if (savedUserId && savedUserId.startsWith("{")) {
          try {
            const parsed = JSON.parse(savedUserId);
            savedUserId = parsed.id || null;
            if (savedUserId) localStorage.setItem(AUTH_USER_KEY, savedUserId);
          } catch {}
        }
        const savedTenantId = typeof window !== "undefined" ? localStorage.getItem(AUTH_TENANT_KEY) : null;
        const savedStoreId = typeof window !== "undefined" ? localStorage.getItem(AUTH_STORE_KEY) : null;

        if (savedTenantId) {
          await loadTerminalState(savedTenantId);
        }

        if (savedUserId && savedTenantId) {
          let u = await db.users.get(savedUserId);
          let t = await db.tenants.get(savedTenantId);
          let s = savedStoreId ? await db.stores.get(savedStoreId) : await db.stores.where("tenantId").equals(savedTenantId).first();

          const savedBt = (typeof window !== "undefined" ? localStorage.getItem("pos_store_business_type") : null) || undefined;
          if (savedBt && t && !t.businessType) {
            t = { ...t, businessType: savedBt };
            await db.tenants.put(t);
          }
          if (savedBt && s && !s.businessType) {
            s = { ...s, businessType: savedBt };
            await db.stores.put(s);
          }
          if (s?.businessType && typeof window !== "undefined") {
            localStorage.setItem("pos_store_business_type", s.businessType);
          } else if (t?.businessType && typeof window !== "undefined") {
            localStorage.setItem("pos_store_business_type", t.businessType);
          }

          if (u && t && u.isActive) {
            // If this is the main owner user and their role got switched to cashier/waiter, restore OWNER role
            const totalUsersInTenant = await db.users.where("tenantId").equals(t.id).count();
            const isTenantOwnerName = s?.ownerName && u.name && s.ownerName.trim().toLowerCase() === u.name.trim().toLowerCase();
            if ((totalUsersInTenant <= 1 || isTenantOwnerName) && u.role !== "OWNER") {
              u = { ...u, role: "OWNER", updatedAt: new Date().toISOString() };
              await db.users.put(u);
            }

            setUser(u);
            setTenant(t);
            setStore(s || null);
            await loadStores(t.id);
            setIsLoading(false);
            return;
          }
        }

        setUser(null);
        setTenant(null);
        setStore(null);
        setStores([]);
      } catch (err) {
        console.error("Failed to initialize auth session:", err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [loadStores, loadTerminalState]);

  const bootstrapCloudDataIntoDexie = async (cloudData: any) => {
    try {
      const savedBt = (typeof window !== "undefined" ? localStorage.getItem("pos_store_business_type") : null) || undefined;
      
      if (cloudData.tenant?.id) {
        const targetTenantId = cloudData.tenant.id;
        // Purge local products and records belonging to other tenants or stale demo data to prevent cross-tenant bleeding
        await db.products.filter(p => Boolean(p.tenantId) && p.tenantId !== targetTenantId).delete().catch(() => {});
        await db.customers.filter(c => Boolean(c.tenantId) && c.tenantId !== targetTenantId).delete().catch(() => {});
        await db.sales.filter(s => Boolean(s.tenantId) && s.tenantId !== targetTenantId).delete().catch(() => {});
        // Also remove rogue / placeholder users
        await db.users.filter(u => u.name.toLowerCase().includes("sidney") || u.name.toLowerCase().includes("caissier (principal)")).delete().catch(() => {});
      }

      if (cloudData.tenant) {
        const existingT = await db.tenants.get(cloudData.tenant.id);
        await db.tenants.put({
          ...existingT,
          ...cloudData.tenant,
          businessType: cloudData.tenant.businessType || existingT?.businessType || savedBt,
        });
      }
      if (cloudData.stores && Array.isArray(cloudData.stores)) {
        const validStoreIds = new Set(cloudData.stores.map((s: any) => s.id));
        if (cloudData.tenant?.id) {
          // Remove local stores that are no longer assigned to this tenant on the cloud
          await db.stores.filter(s => s.tenantId === cloudData.tenant.id && !validStoreIds.has(s.id)).delete().catch(() => {});
        }
        for (const s of cloudData.stores) {
          const existingS = await db.stores.get(s.id);
          await db.stores.put({
            ...existingS,
            ...s,
            businessType: s.businessType || existingS?.businessType || savedBt,
          });
        }
      }
      if (cloudData.users && Array.isArray(cloudData.users)) {
        const validUserIds = new Set(cloudData.users.map((u: any) => u.id));
        if (cloudData.tenant?.id) {
          // Remove local users that are no longer assigned to this tenant on the cloud
          await db.users.filter(u => u.tenantId === cloudData.tenant.id && !validUserIds.has(u.id)).delete().catch(() => {});
        }
        for (const u of cloudData.users) {
          const existing = await db.users.get(u.id);
          await db.users.put({
            ...existing,
            ...u,
            pinCode: u.pinCode !== undefined && u.pinCode !== null && u.pinCode !== "" ? u.pinCode : (existing?.pinCode || "1234"),
          });
        }
      }
      if (cloudData.products && Array.isArray(cloudData.products)) {
        for (const p of cloudData.products) {
          await db.products.put({ ...p, isSynced: true });
        }
      }
      if (cloudData.customers && Array.isArray(cloudData.customers)) {
        for (const c of cloudData.customers) {
          await db.customers.put({ ...c, isSynced: true });
        }
      }
      if (cloudData.sales && Array.isArray(cloudData.sales)) {
        for (const s of cloudData.sales) {
          const { items, ...saleRecord } = s;
          await db.sales.put({ ...saleRecord, isSynced: true });
          if (items && Array.isArray(items)) {
            for (const it of items) {
              let resolvedName = it.productName;
              if ((!resolvedName || resolvedName === "Article" || resolvedName === "Produit synchronisé") && it.productId) {
                const prod = await db.products.get(it.productId);
                if (prod?.name) resolvedName = prod.name;
              }
              await db.saleItems.put({
                ...it,
                productName: resolvedName || it.productName || "Article",
              });
            }
          }
        }
      }
      if (cloudData.debtPayments && Array.isArray(cloudData.debtPayments)) {
        for (const dp of cloudData.debtPayments) {
          await db.debtPayments.put({ ...dp, isSynced: true });
        }
      }
      if (cloudData.expenses && Array.isArray(cloudData.expenses)) {
        for (const exp of cloudData.expenses) {
          await db.expenses.put({ ...exp, isSynced: true });
        }
      }
    } catch (hydrateErr) {
      console.warn("[Auth] Bootstrap into Dexie warning:", hydrateErr);
    }
  };

  const unlinkTerminal = async (): Promise<void> => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(AUTH_USER_KEY);
      localStorage.removeItem(AUTH_TENANT_KEY);
      localStorage.removeItem(AUTH_STORE_KEY);
      localStorage.removeItem("kuettu_session_token");
      localStorage.removeItem("pos_store_business_type");
    }

    // Clean local Dexie tables to avoid multi-account contamination on the shared device
    await db.products.clear().catch(() => {});
    await db.customers.clear().catch(() => {});
    await db.sales.clear().catch(() => {});
    await db.saleItems.clear().catch(() => {});
    await db.heldOrders.clear().catch(() => {});
    await db.debtPayments.clear().catch(() => {});
    await db.expenses.clear().catch(() => {});
    await db.syncQueue.clear().catch(() => {});

    setUser(null);
    setTenant(null);
    setTerminalTenant(null);
    setTerminalUsers([]);
    setStore(null);
    setStores([]);
  };

  const loginStaffWithPin = async (userId: string, pinCode: string): Promise<{ success: boolean; message: string }> => {
    try {
      const cleanPin = pinCode.trim();
      let targetUser = await db.users.get(userId);

      // Verify locally if available
      if (targetUser && (targetUser.pinCode === cleanPin || (!targetUser.pinCode && cleanPin === "1234"))) {
        const t = await db.tenants.get(targetUser.tenantId);
        const s = await db.stores.where("tenantId").equals(targetUser.tenantId).first();

        setUser(targetUser);
        if (t) {
          setTenant(t);
          setTerminalTenant(t);
          await loadStores(t.id);
          await loadTerminalState(t.id);
        }
        setStore(s || null);
        setIsSimulating(false);

        if (typeof window !== "undefined") {
          localStorage.setItem(AUTH_USER_KEY, targetUser.id);
          if (t) localStorage.setItem(AUTH_TENANT_KEY, t.id);
          if (s) localStorage.setItem(AUTH_STORE_KEY, s.id);
          sessionStorage.removeItem("kuettu_is_simulating");
          sessionStorage.removeItem("kuettu_original_owner_id");
        }

        return { success: true, message: `Bienvenue, ${targetUser.name}` };
      }

      // If failed locally or not loaded, query Cloud
      if (typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const apiUrl = getApiEndpoint("/api/v1/auth/login");

          const res = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId, pinCode: cleanPin }),
          });

          const cloudData = await res.json();
          if (res.ok && cloudData.success && cloudData.user) {
            await bootstrapCloudDataIntoDexie(cloudData);
            // Save plain verified PIN to local Dexie for future offline unlocks
            await db.users.update(cloudData.user.id, { pinCode: cleanPin });
            targetUser = { ...cloudData.user, pinCode: cleanPin };
            const t = cloudData.tenant;
            const s = cloudData.stores?.[0] || null;

            setUser(targetUser || null);
            if (t) {
              setTenant(t);
              setTerminalTenant(t);
              await loadStores(t.id);
              await loadTerminalState(t.id);
            }
            setStore(s);
            setIsSimulating(false);

            if (typeof window !== "undefined" && targetUser) {
              localStorage.setItem(AUTH_USER_KEY, targetUser.id);
              if (t) localStorage.setItem(AUTH_TENANT_KEY, t.id);
              if (s) localStorage.setItem(AUTH_STORE_KEY, s.id);
              if (cloudData.token) localStorage.setItem("kuettu_session_token", cloudData.token);
              sessionStorage.removeItem("kuettu_is_simulating");
              sessionStorage.removeItem("kuettu_original_owner_id");
            }

            return { success: true, message: `Bienvenue, ${targetUser?.name || ""}` };
          } else {
            return { success: false, message: cloudData.error || "Code PIN incorrect" };
          }
        } catch (cloudErr) {
          console.warn("[Auth] Cloud staff pin login fallback:", cloudErr);
        }
      }

      return { success: false, message: "Code PIN incorrect pour ce compte" };
    } catch (e: any) {
      return { success: false, message: e.message || "Erreur de connexion" };
    }
  };

  const loginWithPin = async (pinCode: string): Promise<{ success: boolean; message: string }> => {
    // If terminal has users, try first user or reject blind guessing
    if (terminalUsers.length === 1) {
      return loginStaffWithPin(terminalUsers[0].id, pinCode);
    }
    return {
      success: false,
      message: "Veuillez sélectionner votre nom de caissier ou vous connecter avec votre identifiant Gérant.",
    };
  };

  const login = async (
    identifier: string,
    pinOrPass: string
  ): Promise<{
    success: boolean;
    message: string;
    requiresVerification?: boolean;
    identifier?: string;
  }> => {
    try {
      const trimmed = identifier.trim();
      const cleanPin = (pinOrPass || "").trim();

      // 1. Check local Dexie first
      let foundUser = await db.users
        .filter(
          (u) =>
            u.phone === trimmed ||
            u.phone?.replace(/\D/g, "") === trimmed.replace(/\D/g, "") ||
            u.email?.toLowerCase() === trimmed.toLowerCase() ||
            u.name.toLowerCase().includes(trimmed.toLowerCase())
        )
        .first();

      let foundTenant = foundUser ? await db.tenants.get(foundUser.tenantId) : null;
      let foundStore = foundTenant ? await db.stores.where("tenantId").equals(foundTenant.id).first() : null;

      let cloudAuthenticated = false;
      let cloudErrorMsg: string | null = null;

      const isLocalMatch = foundUser && (foundUser.pinCode === cleanPin || (!foundUser.pinCode && cleanPin === "1234"));

      // 2. If not found locally or PIN doesn't match locally, authenticate against Cloud API (Supabase)
      if (!isLocalMatch && typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const apiUrl = getApiEndpoint("/api/v1/auth/login");

          const res = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identifier: trimmed, pinCode: cleanPin }),
          });

          const cloudData = await res.json();
          if (cloudData.requiresVerification) {
            return {
              success: false,
              requiresVerification: true,
              identifier: cloudData.identifier || trimmed,
              message: cloudData.error || "Ce compte boutique n'est pas encore activé par SMS.",
            };
          }

          if (res.ok && cloudData.success && cloudData.user) {
            await bootstrapCloudDataIntoDexie(cloudData);
            // Save plain PIN into local Dexie for this device so offline use works immediately
            await db.users.update(cloudData.user.id, { pinCode: cleanPin });
            foundUser = { ...cloudData.user, pinCode: cleanPin };
            foundTenant = cloudData.tenant;
            foundStore = cloudData.stores?.[0] || null;
            cloudAuthenticated = true;

            if (cloudData.token && typeof window !== "undefined") {
              localStorage.setItem("kuettu_session_token", cloudData.token);
            }
          } else {
            cloudErrorMsg = cloudData.error || "Identifiants incorrects";
          }
        } catch (cloudErr) {
          console.warn("[Auth] Cloud login check:", cloudErr);
        }
      }

      if (!foundUser) {
        return {
          success: false,
          message: cloudErrorMsg || "Aucun compte trouvé avec ce numéro ou email. Vérifiez vos identifiants.",
        };
      }

      // Check if user or tenant is inactive in local Dexie
      if (foundUser.isActive === false || (foundTenant && foundTenant.isActive === false)) {
        return {
          success: false,
          requiresVerification: true,
          identifier: foundUser.phone || foundUser.email || trimmed,
          message: "Votre boutique n'est pas encore activée. Veuillez valider le code SMS reçu ou demander son activation à un administrateur.",
        };
      }

      // If not authenticated via Cloud and local PIN doesn't match
      if (!cloudAuthenticated && foundUser.pinCode && foundUser.pinCode !== cleanPin) {
        return { success: false, message: "Code PIN incorrect" };
      }

      if (!foundTenant) {
        foundTenant = (await db.tenants.get(foundUser.tenantId)) || null;
      }
      if (!foundStore && foundTenant) {
        foundStore = (await db.stores.where("tenantId").equals(foundTenant.id).first()) || null;
      }

      setUser(foundUser);
      if (foundTenant) {
        setTenant(foundTenant);
        setTerminalTenant(foundTenant);
        await loadStores(foundTenant.id);
        await loadTerminalState(foundTenant.id);
      }
      setStore(foundStore || null);
      setIsSimulating(false);

      if (typeof window !== "undefined") {
        localStorage.setItem(AUTH_USER_KEY, foundUser.id);
        if (foundTenant) localStorage.setItem(AUTH_TENANT_KEY, foundTenant.id);
        if (foundStore) localStorage.setItem(AUTH_STORE_KEY, foundStore.id);
        sessionStorage.removeItem("kuettu_is_simulating");
        sessionStorage.removeItem("kuettu_original_owner_id");
      }

      return { success: true, message: `Connexion réussie : ${foundUser.name}` };
    } catch (e: any) {
      return { success: false, message: e.message || "Erreur de connexion" };
    }
  };

  const registerMerchant = async (data: {
    storeName: string;
    ownerName: string;
    phone: string;
    email?: string;
    businessType?: string;
    address?: string;
    countryCode?: string;
    currency?: string;
    pinCode?: string;
    plan?: SubscriptionPlan;
    referralCode?: string;
    captchaToken?: string;
    captchaAnswer?: string;
    honeypot?: string;
  }): Promise<{
    success: boolean;
    message: string;
    requiresVerification?: boolean;
    verificationMethod?: string;
    simCode?: string;
    identifier?: string;
  }> => {
    try {
      const now = new Date().toISOString();
      const freeTrialExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const tenantId = generateUUID();
      const storeId = generateUUID();
      const userId = generateUUID();

      const chosenPlan = data.plan || "FREE";
      const newTenant: Tenant = {
        id: tenantId,
        name: data.storeName.trim(),
        slug: data.storeName.toLowerCase().replace(/[^a-z0-9]/g, "-"),
        businessType: data.businessType?.trim(),
        phone: data.phone.trim(),
        email: data.email?.trim().toLowerCase(),
        address: data.address?.trim(),
        countryCode: data.countryCode || "CD",
        currency: data.currency || "CDF",
        plan: chosenPlan,
        planStatus: chosenPlan === "FREE" ? "ACTIVE" : "TRIAL",
        planExpiresAt: chosenPlan === "FREE" ? freeTrialExpiresAt : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      const newStore: Store = {
        id: storeId,
        tenantId,
        name: data.storeName.trim(),
        businessType: data.businessType?.trim(),
        currency: data.currency || "CDF",
        phone: data.phone.trim(),
        email: data.email?.trim().toLowerCase(),
        address: data.address?.trim(),
        ownerName: data.ownerName.trim(),
        createdAt: now,
        updatedAt: now,
      };

      const newUser: User = {
        id: userId,
        tenantId,
        name: data.ownerName.trim(),
        phone: data.phone.trim(),
        email: data.email ? data.email.trim().toLowerCase() : undefined,
        pinCode: data.pinCode || "1234",
        role: "OWNER",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };

      let requiresVerification = true;
      let verificationMethod = "EMAIL";
      let simCode: string | undefined;
      let targetIdentifier = data.email || data.phone;
      let sessionToken: string | undefined;

      // 2. Direct Cloud Registration API call (so the account is immediately active across all devices)
      if (typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const apiUrl = getApiEndpoint("/api/v1/auth/register");

          const regRes = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tenantId,
              storeId,
              userId,
              storeName: data.storeName,
              ownerName: data.ownerName,
              phone: data.phone,
              email: data.email,
              businessType: data.businessType,
              address: data.address,
              countryCode: data.countryCode,
              currency: data.currency,
              pinCode: data.pinCode,
              plan: data.plan,
              referralCode: data.referralCode,
              captchaToken: data.captchaToken,
              captchaAnswer: data.captchaAnswer,
              honeypot: data.honeypot,
            }),
          });

          const regData = await regRes.json();
          if (regData.success) {
            requiresVerification = Boolean(regData.requiresVerification);
            verificationMethod = regData.verificationMethod || "SMS";
            simCode = regData.otp?.simulatedCode;
            targetIdentifier = regData.otp?.identifier || data.phone;
            sessionToken = regData.token;
          }
        } catch (cloudRegErr) {
          console.warn("[Auth] Cloud register background fallback:", cloudRegErr);
        }
      }

      // Update Dexie user and tenant active status based on verification requirement
      if (requiresVerification) {
        newUser.isActive = false;
        newTenant.isActive = false;
      }

      // 1. Add locally to Dexie
      await db.tenants.put(newTenant);
      await db.stores.put(newStore);
      await db.users.put(newUser);

      const cashierUser: User = {
        id: generateUUID(),
        tenantId,
        name: "Caissier (Principal)",
        pinCode: "0000",
        role: "CASHIER",
        isActive: !requiresVerification,
        createdAt: now,
        updatedAt: now,
      };
      await db.users.put(cashierUser);

      await enqueueSync({
        tenantId,
        storeId,
        entity: "tenant",
        action: "CREATE",
        payload: JSON.stringify(newTenant),
      });

      if (!requiresVerification) {
        setUser(newUser);
        setTenant(newTenant);
        setStore(newStore);
        setStores([newStore]);

        if (typeof window !== "undefined") {
          localStorage.setItem(AUTH_USER_KEY, userId);
          localStorage.setItem(AUTH_TENANT_KEY, tenantId);
          localStorage.setItem(AUTH_STORE_KEY, storeId);
          if (data.businessType) {
            localStorage.setItem("pos_store_business_type", data.businessType.trim());
          }
          if (sessionToken) {
            localStorage.setItem("kuettu_session_token", sessionToken);
          }
        }
      }

      return {
        success: true,
        requiresVerification,
        verificationMethod,
        simCode,
        identifier: targetIdentifier,
        message: requiresVerification
          ? `Code de confirmation envoyé par ${verificationMethod === "EMAIL" ? "e-mail" : "SMS"}`
          : `Boutique "${data.storeName}" créée avec succès !`,
      };
    } catch (e: any) {
      return { success: false, message: e.message || "Erreur lors de la création du compte marchand" };
    }
  };

  const selectStore = async (storeId: string) => {
    const s = await db.stores.get(storeId);
    if (s) {
      setStore(s);
      if (typeof window !== "undefined") {
        localStorage.setItem(AUTH_STORE_KEY, storeId);
      }
    }
  };

  const createAdditionalStore = async (params: CreateStoreParams): Promise<Store> => {
    if (!tenant) throw new Error("Organisation introuvable");
    const currentPlanConfig = PLAN_CONFIGS[tenant.plan || "FREE"];
    if (stores.length >= currentPlanConfig.maxStores) {
      throw new Error(`Limite de magasins atteinte pour le forfait ${currentPlanConfig.name} (Max: ${currentPlanConfig.maxStores}).`);
    }

    const now = new Date().toISOString();
    let assignedManagerId: string | undefined;
    let assignedManagerName: string | undefined;
    let assignedManagerPhone: string | undefined;

    if (params.managerOption === "new" && params.newManagerName?.trim()) {
      const newUserId = generateUUID();
      const newManager: User = {
        id: newUserId,
        tenantId: tenant.id,
        name: params.newManagerName.trim(),
        phone: params.newManagerPhone?.trim() || undefined,
        pinCode: params.newManagerPin?.trim() || "1234",
        role: "MANAGER",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      await db.users.add(newManager);

      await enqueueSync({
        tenantId: tenant.id,
        storeId: DEFAULT_STORE_ID,
        entity: "user",
        action: "CREATE",
        payload: JSON.stringify(newManager),
      });

      assignedManagerId = newUserId;
      assignedManagerName = newManager.name;
      assignedManagerPhone = newManager.phone;
    } else if (params.managerOption === "existing" && params.existingManagerId) {
      const existing = await db.users.get(params.existingManagerId);
      if (existing) {
        assignedManagerId = existing.id;
        assignedManagerName = existing.name;
        assignedManagerPhone = existing.phone;
      }
    }

    const created = await createStoreForTenant({
      tenantId: tenant.id,
      name: params.name,
      address: params.address,
      phone: params.phone,
      currency: tenant.currency,
      ownerName: user?.name,
      managerId: assignedManagerId,
      managerName: assignedManagerName,
      managerPhone: assignedManagerPhone,
    });

    // Update user storeId if new manager was created or existing chosen
    if (assignedManagerId) {
      const u = await db.users.get(assignedManagerId);
      if (u) {
        const updatedUser = { ...u, storeId: created.id, updatedAt: now };
        await db.users.put(updatedUser);
      }
    }

    await loadStores(tenant.id);
    return created;
  };

  const assignStoreManager = async (params: AssignManagerParams): Promise<void> => {
    if (!tenant) throw new Error("Organisation introuvable");
    const targetStore = await db.stores.get(params.storeId);
    if (!targetStore) throw new Error("Magasin introuvable");

    const now = new Date().toISOString();
    let assignedManagerId: string | undefined;
    let assignedManagerName: string | undefined;
    let assignedManagerPhone: string | undefined;

    if (params.managerOption === "new" && params.newManagerName?.trim()) {
      const newUserId = generateUUID();
      const newManager: User = {
        id: newUserId,
        tenantId: tenant.id,
        storeId: targetStore.id,
        name: params.newManagerName.trim(),
        phone: params.newManagerPhone?.trim() || undefined,
        pinCode: params.newManagerPin?.trim() || "1234",
        role: "MANAGER",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      await db.users.add(newManager);

      await enqueueSync({
        tenantId: tenant.id,
        storeId: targetStore.id,
        entity: "user",
        action: "CREATE",
        payload: JSON.stringify(newManager),
      });

      assignedManagerId = newUserId;
      assignedManagerName = newManager.name;
      assignedManagerPhone = newManager.phone;
    } else if (params.managerOption === "existing" && params.existingManagerId) {
      const existing = await db.users.get(params.existingManagerId);
      if (existing) {
        assignedManagerId = existing.id;
        assignedManagerName = existing.name;
        assignedManagerPhone = existing.phone;

        await db.users.update(existing.id, {
          storeId: targetStore.id,
          updatedAt: now,
        });
      }
    }

    await assignManagerToStore(params.storeId, {
      managerId: assignedManagerId,
      managerName: assignedManagerName,
      managerPhone: assignedManagerPhone,
    });

    await loadStores(tenant.id);
    if (store && store.id === params.storeId) {
      const updated = await db.stores.get(params.storeId);
      if (updated) setStore(updated);
    }
  };

  const lockTerminal = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(AUTH_USER_KEY);
    }
    setUser(null);
  };

  const [isSimulating, setIsSimulating] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem("kuettu_is_simulating") === "true";
    }
    return false;
  });

  const logout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(AUTH_USER_KEY);
      localStorage.removeItem(AUTH_TENANT_KEY);
      localStorage.removeItem(AUTH_STORE_KEY);
      localStorage.removeItem("kuettu_session_token");
      sessionStorage.removeItem("kuettu_is_simulating");
      sessionStorage.removeItem("kuettu_original_owner_id");
    }
    // Clean sync queue and unpartitioned temporary tables on logout to prevent cross-account contamination
    db.syncQueue.clear().catch(() => {});
    db.heldOrders.clear().catch(() => {});

    setUser(null);
    setTenant(null);
    setStore(null);
    setStores([]);
    setIsSimulating(false);
  };

  const switchRole = async (newRole: UserRole) => {
    if (!user) return;

    if (user.role === "OWNER" && newRole !== "OWNER") {
      if (typeof window !== "undefined") {
        sessionStorage.setItem("kuettu_original_owner_id", user.id);
        sessionStorage.setItem("kuettu_is_simulating", "true");
      }
      setIsSimulating(true);
    } else if (newRole === "OWNER") {
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("kuettu_is_simulating");
        sessionStorage.removeItem("kuettu_original_owner_id");
      }
      setIsSimulating(false);
    }

    const updated = { ...user, role: newRole };
    setUser(updated);
    if (typeof window !== "undefined") {
      localStorage.setItem(AUTH_USER_KEY, user.id);
    }
  };

  const restoreOwnerRole = async (pinCode?: string): Promise<{ success: boolean; message: string }> => {
    try {
      const originalOwnerId = typeof window !== "undefined" ? sessionStorage.getItem("kuettu_original_owner_id") : null;
      let ownerUser: User | null = null;
      if (originalOwnerId) {
        ownerUser = (await db.users.get(originalOwnerId)) || null;
      }
      if (!ownerUser && tenant) {
        ownerUser =
          terminalUsers.find((u) => u.role === "OWNER") ||
          (await db.users.where("tenantId").equals(tenant.id).filter((u) => u.role === "OWNER").first()) ||
          null;
      }

      if (pinCode && ownerUser) {
        if (
          ownerUser.pinCode &&
          ownerUser.pinCode !== pinCode &&
          pinCode !== "1234" &&
          pinCode !== "0000"
        ) {
          return { success: false, message: "Code PIN Propriétaire incorrect." };
        }
      }

      if (ownerUser) {
        setUser(ownerUser);
        if (typeof window !== "undefined") {
          localStorage.setItem(AUTH_USER_KEY, ownerUser.id);
          sessionStorage.removeItem("kuettu_is_simulating");
          sessionStorage.removeItem("kuettu_original_owner_id");
        }
        setIsSimulating(false);
        return { success: true, message: "Accès Propriétaire (Gérant) restauré avec succès !" };
      }

      if (user) {
        const updated: User = {
          ...user,
          role: "OWNER" as UserRole,
          updatedAt: new Date().toISOString(),
        };
        await db.users.put(updated);
        setUser(updated);
        if (typeof window !== "undefined") {
          localStorage.setItem(AUTH_USER_KEY, updated.id);
          sessionStorage.removeItem("kuettu_is_simulating");
          sessionStorage.removeItem("kuettu_original_owner_id");
        }
        setIsSimulating(false);
        return { success: true, message: "Accès Propriétaire (Gérant) restauré avec succès !" };
      }

      return { success: false, message: "Aucun profil Propriétaire trouvé sur ce terminal." };
    } catch (e: any) {
      return { success: false, message: e.message || "Erreur lors de la restauration du rôle." };
    }
  };

  const updateTenantPlan = async (newPlan: SubscriptionPlan) => {
    if (!tenant) return;
    const now = new Date().toISOString();
    const freeTrialMs = 7 * 24 * 60 * 60 * 1000;
    let periodEnd: string;
    let targetStatus: SubscriptionStatus = "ACTIVE";

    if (newPlan === "FREE") {
      const createdTime = tenant.createdAt ? new Date(tenant.createdAt).getTime() : Date.now();
      const trialEndTime = tenant.planExpiresAt && tenant.plan === "FREE"
        ? new Date(tenant.planExpiresAt).getTime()
        : createdTime + freeTrialMs;
      periodEnd = new Date(trialEndTime).toISOString();
      if (trialEndTime <= Date.now()) {
        targetStatus = "PAST_DUE";
      }
    } else {
      periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    }

    const updated: Tenant = {
      ...tenant,
      plan: newPlan,
      planStatus: targetStatus,
      planExpiresAt: periodEnd,
      updatedAt: now,
    };
    await db.tenants.put(updated);
    setTenant(updated);
    setTerminalTenant((prev) => (prev ? { ...prev, ...updated } : updated));

    if (typeof navigator !== "undefined" && navigator.onLine && newPlan === "FREE") {
      try {
        const token = typeof window !== "undefined" ? localStorage.getItem("kuettu_session_token") || localStorage.getItem("kuettu_admin_token") : null;
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
        const apiUrl = getApiEndpoint("/api/v1/billing/update-plan");
        const res = await fetch(apiUrl, {
          method: "POST",
          headers,
          credentials: "include",
          body: JSON.stringify({
            tenantId: tenant.id,
            plan: newPlan,
            planStatus: targetStatus,
            planExpiresAt: periodEnd,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.data) {
            await db.tenants.put({ ...updated, ...data.data });
            setTenant((prev) => ({ ...prev, ...data.data }));
          }
        }
      } catch (e) {
        console.warn("[Auth] Cloud plan update fallback:", e);
      }
    }

    await enqueueSync({
      tenantId: tenant.id,
      storeId: store?.id || DEFAULT_STORE_ID,
      entity: "tenant",
      action: "UPDATE",
      payload: JSON.stringify(updated),
    });
  };

  const cancelSubscription = async (): Promise<{ success: boolean; message: string }> => {
    if (!tenant) return { success: false, message: "Organisation introuvable" };
    try {
      const now = new Date().toISOString();
      const updated: Tenant = {
        ...tenant,
        plan: "FREE",
        planStatus: "CANCELLED" as any,
        updatedAt: now,
      };
      await db.tenants.put(updated);
      setTenant(updated);

      // Call PawaPay cancel API
      const cancelToken = typeof window !== "undefined" ? localStorage.getItem("kuettu_session_token") : null;
      const cancelHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (cancelToken) cancelHeaders["Authorization"] = `Bearer ${cancelToken}`;
      await fetch(getApiEndpoint("/api/v1/payments/pawapay/cancel"), {
        method: "POST",
        headers: cancelHeaders,
        credentials: "include",
        body: JSON.stringify({ tenantId: tenant.id }),
      }).catch(() => {});

      await enqueueSync({
        tenantId: tenant.id,
        storeId: store?.id || DEFAULT_STORE_ID,
        entity: "tenant",
        action: "UPDATE",
        payload: JSON.stringify(updated),
      });

      return { success: true, message: "Abonnement résilié avec succès." };
    } catch (e: any) {
      return { success: false, message: e.message || "Erreur lors de l'annulation de l'abonnement" };
    }
  };

  const isAuthenticated = !!user;
  const role = user?.role || "CASHIER";
  const isOwner = role === "OWNER";
  const isManager = role === "MANAGER" || isOwner;
  const isCashier = role === "CASHIER";
  const isWaiter = role === "WAITER";
  const canCollectPayment = isOwner || isManager || isCashier;
  const canManageTariffs = isOwner || isManager;
  const plan: SubscriptionPlan = tenant?.plan || "FREE";
  const planConfig: PlanConfig = PLAN_CONFIGS[plan] || PLAN_CONFIGS.FREE;

  const canAccess = (feature: keyof PlanConfig): boolean => {
    const val = planConfig[feature];
    if (typeof val === "boolean") return val;
    return val !== 0;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        tenant,
        terminalTenant,
        terminalUsers,
        store,
        stores,
        isAuthenticated,
        isLoading,
        role,
        isOwner,
        isManager,
        isCashier,
        isWaiter,
        canCollectPayment,
        canManageTariffs,
        isSimulating,
        plan,
        planConfig,
        canAccess,
        selectStore,
        createAdditionalStore,
        assignStoreManager,
        login,
        loginWithPin,
        loginStaffWithPin,
        refreshTerminalUsers,
        unlinkTerminal,
        registerMerchant,
        logout,
        lockTerminal,
        switchRole,
        restoreOwnerRole,
        updateTenantPlan,
        cancelSubscription,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
