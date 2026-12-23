import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SyncPushRequestSchema } from "@/lib/shared/schemas";
import type { SyncPushResponse, StockDeltaPayload } from "@/lib/shared/types";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limiter";
import { extractRequestToken, verifySessionToken, createSessionToken } from "@/lib/security/jwt";
import { hashPinCode } from "@/lib/security/password";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const VALID_PAYMENT_METHODS = [
  "CASH", "MPESA", "AIRTEL_MONEY", "ORANGE_MONEY", "AFRIMONEY",
  "ILLICOCASH", "EQUITY_BCDC", "PEPELE_MOBILE",
  "WAVE", "MTN_MOMO", "MOOV_MONEY", "CREDIT", "CARD", "MIXED",
];

function sanitizeSyncPrice(val: any): number {
  if (val === null || val === undefined || isNaN(Number(val))) return 0;
  return Math.max(0, Number(val));
}

function sanitizeSyncDebt(val: any): number {
  if (val === null || val === undefined || isNaN(Number(val))) return 0;
  return Math.max(0, Number(val));
}

async function isStoreOwnedByTenant(storeId: string | undefined, tenantId: string): Promise<boolean> {
  if (!storeId) return false;
  const storeRec = await prisma.store.findFirst({
    where: { id: storeId, tenantId },
    select: { id: true },
  });
  return Boolean(storeRec);
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const token = extractRequestToken(req) || req.cookies.get("kuettu_admin_token")?.value || "";

    // Rate Limit: 120 sync requests per minute per IP
    const rateLimit = checkRateLimit(`sync:${ip}`, {
      limit: 120,
      windowMs: 60 * 1000,
      blockDurationMs: 5 * 60 * 1000,
    });

    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: rateLimit.message },
        { status: 429 }
      );
    }

    // Mandatory JWT authentication
    const session = token ? verifySessionToken(token) : null;
    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Non autorisé : session valide requise pour la synchronisation" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parseResult = SyncPushRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Payload de synchronisation SaaS invalide",
          details: parseResult.error.format(),
        },
        { status: 400 }
      );
    }

    const rawData = parseResult.data;
    const isSuperAdmin = session.role === "SUPER_ADMIN" && session.tenantId === "global-platform-admin";
    const isOwnerOrManager = session.role === "OWNER" || session.role === "MANAGER" || isSuperAdmin;
    const isOwner = session.role === "OWNER" || isSuperAdmin;

    const tenantId: string = isSuperAdmin && rawData.tenantId ? rawData.tenantId : session.tenantId;
    if (!tenantId || tenantId === "00000000-0000-4000-8000-000000000000") {
      return NextResponse.json(
        { success: false, error: "Organisation invalide" },
        { status: 403 }
      );
    }

    const storeId: string = rawData.storeId;
    let isDbConnected = Boolean(process.env.DATABASE_URL);

    // Verify top-level storeId belongs to authenticated tenant (if it exists)
    if (isDbConnected && storeId && storeId !== "00000000-0000-4000-8000-000000000001") {
      const existingStore = await prisma.store.findUnique({
        where: { id: storeId },
        select: { tenantId: true },
      });
      if (existingStore && existingStore.tenantId !== tenantId) {
        return NextResponse.json(
          { success: false, error: "Accès refusé : boutique externe à votre organisation" },
          { status: 403 }
        );
      }
    }

    // Re-issue a fresh token ONLY for an already verified session
    const refreshedToken = createSessionToken({
      userId: session.userId,
      tenantId: session.tenantId,
      role: session.role,
      phone: session.phone,
      storeId: session.storeId || storeId,
    });

    const lastPulledAt = rawData.lastPulledAt || undefined;
    const mutations = rawData.mutations;
    const syncedIds: string[] = [];
    const failedIds: Array<{ id: string; error: string }> = [];
    const now = new Date();

    if (isDbConnected) {
      // Ensure the authenticated tenant exists (without overwriting any existing fields)
      const tenantExists = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true },
      });

      if (!tenantExists) {
        return NextResponse.json(
          { success: false, error: "Organisation introuvable" },
          { status: 404 }
        );
      }

      // Create default store record only if it does not exist yet
      if (storeId && storeId !== "00000000-0000-4000-8000-000000000001") {
        await prisma.store
          .upsert({
            where: { id: storeId },
            update: {},
            create: {
              id: storeId,
              tenantId,
              name: "Boutique Principale",
              currency: "CDF",
              createdAt: now,
              updatedAt: now,
            },
          })
          .catch(() => {});
      }

      for (const mutation of mutations) {
        try {
          const { id, entity, action, data } = mutation;

          const resolveValidStoreId = async (candidateStoreId?: string): Promise<string | null> => {
            const target = candidateStoreId || storeId;
            if (!target) return null;
            const owned = await isStoreOwnedByTenant(target, tenantId);
            return owned ? target : null;
          };

          if (entity === "product" && action === "STOCK_DELTA") {
            const payload = data as StockDeltaPayload;
            const existingProduct = await prisma.product.findUnique({
              where: { id: payload.productId },
              select: { tenantId: true },
            });

            if (existingProduct) {
              if (existingProduct.tenantId !== tenantId) {
                failedIds.push({ id, error: "Accès refusé (ressource externe)" });
                continue;
              }
              await prisma.product.updateMany({
                where: { id: payload.productId, tenantId },
                data: {
                  stockQuantity: { increment: Number(payload.deltaQuantity || 0) },
                  updatedAt: now,
                  isSynced: true,
                },
              });
            } else {
              const targetStoreId = await resolveValidStoreId(payload.storeId);
              if (!targetStoreId) {
                failedIds.push({ id, error: "Boutique invalide pour ce produit" });
                continue;
              }
              await prisma.product.create({
                data: {
                  id: payload.productId,
                  tenantId,
                  storeId: targetStoreId,
                  name: "Produit synchronisé",
                  unitPrice: 0,
                  costPrice: 0,
                  stockQuantity: Math.max(0, Number(payload.deltaQuantity || 0)),
                  category: "Général",
                  isSynced: true,
                  createdAt: now,
                  updatedAt: now,
                },
              });
            }
            syncedIds.push(id);
          } else if (entity === "product" && (action === "CREATE" || action === "UPDATE")) {
            const existingProduct = await prisma.product.findUnique({
              where: { id: data.id },
              select: { tenantId: true },
            });
            if (existingProduct && existingProduct.tenantId !== tenantId) {
              failedIds.push({ id, error: "Accès refusé (ressource externe)" });
              continue;
            }

            const targetStoreId = await resolveValidStoreId(data.storeId);
            if (!targetStoreId) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }

            const cleanUnitPrice = data.unitPrice !== undefined ? sanitizeSyncPrice(data.unitPrice) : undefined;
            const cleanCostPrice = data.costPrice !== undefined ? sanitizeSyncPrice(data.costPrice) : undefined;

            if (existingProduct) {
              await prisma.product.updateMany({
                where: { id: data.id, tenantId },
                data: {
                  name: data.name ?? undefined,
                  unitPrice: cleanUnitPrice,
                  costPrice: cleanCostPrice,
                  stockQuantity: data.stockQuantity !== undefined ? data.stockQuantity : undefined,
                  minStockAlert: data.minStockAlert !== undefined ? data.minStockAlert : undefined,
                  category: data.category ?? undefined,
                  barcode: data.barcode !== undefined ? data.barcode : undefined,
                  imageUrl: data.imageUrl !== undefined ? data.imageUrl : undefined,
                  isSynced: true,
                  updatedAt: now,
                },
              });
            } else {
              await prisma.product.create({
                data: {
                  id: data.id,
                  tenantId,
                  storeId: targetStoreId,
                  name: data.name || "Article",
                  unitPrice: cleanUnitPrice ?? 0,
                  costPrice: cleanCostPrice ?? 0,
                  stockQuantity: data.stockQuantity ?? 0,
                  minStockAlert: data.minStockAlert ?? 5,
                  category: data.category ?? "Général",
                  barcode: data.barcode || null,
                  imageUrl: data.imageUrl || null,
                  isSynced: true,
                  createdAt: new Date(data.createdAt || now),
                  updatedAt: now,
                },
              });
            }
            syncedIds.push(id);
          } else if (entity === "product" && action === "DELETE") {
            if (data?.id) {
              await prisma.product.deleteMany({
                where: { id: data.id, tenantId },
              });
            }
            syncedIds.push(id);
          } else if (entity === "customer" && (action === "CREATE" || action === "UPDATE")) {
            const existingCustomer = await prisma.customer.findUnique({
              where: { id: data.id },
              select: { tenantId: true },
            });
            if (existingCustomer && existingCustomer.tenantId !== tenantId) {
              failedIds.push({ id, error: "Accès refusé (ressource externe)" });
              continue;
            }

            const targetStoreId = await resolveValidStoreId(data.storeId);
            if (!targetStoreId) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }

            const cleanDebt = data.currentDebtBalance !== undefined ? sanitizeSyncDebt(data.currentDebtBalance) : undefined;

            if (existingCustomer) {
              await prisma.customer.updateMany({
                where: { id: data.id, tenantId },
                data: {
                  name: data.name ?? undefined,
                  phone: data.phone !== undefined ? data.phone : undefined,
                  currentDebtBalance: cleanDebt,
                  isSynced: true,
                  updatedAt: now,
                },
              });
            } else {
              await prisma.customer.create({
                data: {
                  id: data.id,
                  tenantId,
                  storeId: targetStoreId,
                  name: data.name || "Client",
                  phone: data.phone || null,
                  currentDebtBalance: cleanDebt ?? 0,
                  isSynced: true,
                  createdAt: new Date(data.createdAt || now),
                  updatedAt: now,
                },
              });
            }
            syncedIds.push(id);
          } else if (entity === "customer" && action === "DELETE") {
            if (data?.id) {
              await prisma.customer.deleteMany({
                where: { id: data.id, tenantId },
              });
            }
            syncedIds.push(id);
          } else if (entity === "sale" && action === "CREATE") {
            const existingSale = await prisma.sale.findUnique({
              where: { id: data.id },
              select: { tenantId: true },
            });
            if (existingSale && existingSale.tenantId !== tenantId) {
              failedIds.push({ id, error: "Accès refusé (ressource externe)" });
              continue;
            }

            const targetStoreId = await resolveValidStoreId(data.storeId);
            if (!targetStoreId) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }

            // Ensure customer exists and belongs to this tenant if customerId is provided
            let validCustomerId: string | null = null;
            if (data.customerId) {
              try {
                const existingCust = await prisma.customer.findUnique({
                  where: { id: data.customerId },
                  select: { id: true, tenantId: true },
                });
                if (existingCust) {
                  validCustomerId = existingCust.tenantId === tenantId ? existingCust.id : null;
                } else {
                  const cust = await prisma.customer.create({
                    data: {
                      id: data.customerId,
                      tenantId,
                      storeId: targetStoreId,
                      name: data.customerName || "Client",
                      createdAt: new Date(data.createdAt || now),
                      updatedAt: now,
                    },
                  });
                  validCustomerId = cust.id;
                }
              } catch {
                validCustomerId = null;
              }
            }

            // Ensure user exists and belongs to this tenant if userId is provided
            let validUserId: string | null = null;
            if (data.userId) {
              try {
                const usr = await prisma.user.findFirst({
                  where: { id: data.userId, tenantId },
                  select: { id: true },
                });
                if (usr) validUserId = usr.id;
              } catch {
                validUserId = null;
              }
            }

            // Ensure products exist and belong to this tenant for all items
            const validItems: any[] = [];
            if (data.items && Array.isArray(data.items)) {
              for (const it of data.items) {
                const prodId = it.productId || it.product?.id || it.id;
                if (prodId) {
                  try {
                    const existingProd = await prisma.product.findUnique({
                      where: { id: prodId },
                      select: { id: true, tenantId: true },
                    });
                    if (existingProd) {
                      if (existingProd.tenantId !== tenantId) continue;
                    } else {
                      await prisma.product.create({
                        data: {
                          id: prodId,
                          tenantId,
                          storeId: targetStoreId,
                          name: it.productName || it.product?.name || "Produit synchronisé",
                          unitPrice: sanitizeSyncPrice(it.unitPrice),
                          costPrice: sanitizeSyncPrice(it.costPrice),
                          stockQuantity: 0,
                          category: "Général",
                          createdAt: new Date(it.createdAt || now),
                          updatedAt: now,
                        },
                      });
                    }
                    validItems.push({
                      id: it.id || undefined,
                      productId: prodId,
                      quantity: Number(it.quantity || 1),
                      unitPrice: sanitizeSyncPrice(it.unitPrice),
                      costPrice: sanitizeSyncPrice(it.costPrice),
                      createdAt: new Date(it.createdAt || now),
                    });
                  } catch (itemErr) {
                    console.warn("[Sync] Ensure item product failed:", itemErr);
                  }
                }
              }
            }

            const paymentMethod = VALID_PAYMENT_METHODS.includes(data.paymentMethod)
              ? data.paymentMethod
              : "CASH";

            if (existingSale) {
              await prisma.sale.updateMany({
                where: { id: data.id, tenantId },
                data: {
                  status: data.status || "COMPLETED",
                  isSynced: true,
                  updatedAt: now,
                },
              });
            } else {
              await prisma.sale.create({
                data: {
                  id: data.id,
                  tenantId,
                  storeId: targetStoreId,
                  customerId: validCustomerId,
                  userId: validUserId || session.userId || null,
                  totalAmount: sanitizeSyncPrice(data.totalAmount),
                  amountPaid: sanitizeSyncPrice(data.amountPaid),
                  debtAmount: sanitizeSyncDebt(data.debtAmount),
                  paymentMethod,
                  status: data.status || "COMPLETED",
                  receiptNumber: data.receiptNumber,
                  notes: data.notes,
                  isSynced: true,
                  createdAt: new Date(data.createdAt || now),
                  updatedAt: now,
                  items: validItems.length > 0 ? { create: validItems } : undefined,
                },
              });
            }
            syncedIds.push(id);
          } else if (entity === "debt_payment" && action === "CREATE") {
            const existingPayment = await prisma.debtPayment.findUnique({
              where: { id: data.id },
              select: { tenantId: true },
            });
            if (existingPayment && existingPayment.tenantId !== tenantId) {
              failedIds.push({ id, error: "Accès refusé (ressource externe)" });
              continue;
            }

            const targetStoreId = await resolveValidStoreId(data.storeId);
            if (!targetStoreId) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }

            if (data.customerId) {
              const existingCust = await prisma.customer.findUnique({
                where: { id: data.customerId },
                select: { tenantId: true },
              });
              if (existingCust && existingCust.tenantId !== tenantId) {
                failedIds.push({ id, error: "Accès refusé (client externe)" });
                continue;
              }
              if (!existingCust) {
                await prisma.customer
                  .create({
                    data: {
                      id: data.customerId,
                      tenantId,
                      storeId: targetStoreId,
                      name: data.customerName || "Client",
                      createdAt: new Date(data.createdAt || now),
                      updatedAt: now,
                    },
                  })
                  .catch(() => {});
              }
            }

            const paymentMethod = VALID_PAYMENT_METHODS.includes(data.paymentMethod)
              ? data.paymentMethod
              : "CASH";

            if (existingPayment) {
              await prisma.debtPayment.updateMany({
                where: { id: data.id, tenantId },
                data: { isSynced: true, updatedAt: now },
              });
            } else {
              await prisma.debtPayment.create({
                data: {
                  id: data.id,
                  tenantId,
                  storeId: targetStoreId,
                  customerId: data.customerId,
                  amount: sanitizeSyncPrice(data.amount),
                  paymentMethod,
                  notes: data.notes,
                  isSynced: true,
                  createdAt: new Date(data.createdAt || now),
                  updatedAt: now,
                },
              });
            }
            syncedIds.push(id);
          } else if (entity === "tenant" && (action === "CREATE" || action === "UPDATE")) {
            // Strictly restrict tenant updates to the authenticated OWNER of this exact tenant.
            // Never allow modifying plan/planStatus/planExpiresAt via sync.
            if (!isOwner) {
              failedIds.push({ id, error: "Accès refusé : rôle Propriétaire requis" });
              continue;
            }
            if (data?.id && data.id !== tenantId && !isSuperAdmin) {
              failedIds.push({ id, error: "Accès refusé (organisation externe)" });
              continue;
            }
            if (data.name) {
              await prisma.tenant
                .update({
                  where: { id: tenantId },
                  data: {
                    name: data.name || undefined,
                    phone: data.phone || undefined,
                    businessType: data.businessType ?? undefined,
                    currency: data.currency || undefined,
                    updatedAt: now,
                  },
                })
                .catch(() => {});
            }
            syncedIds.push(id);
          } else if (entity === "store" && (action === "CREATE" || action === "UPDATE")) {
            if (!isOwnerOrManager) {
              failedIds.push({ id, error: "Accès refusé : rôle Propriétaire ou Gérant requis" });
              continue;
            }

            if (data.id) {
              const existingStore = await prisma.store.findUnique({
                where: { id: data.id },
                select: { tenantId: true },
              });
              if (existingStore && existingStore.tenantId !== tenantId) {
                failedIds.push({ id, error: "Accès refusé (boutique externe)" });
                continue;
              }
              if (existingStore) {
                await prisma.store
                  .updateMany({
                    where: { id: data.id, tenantId },
                    data: {
                      name: data.name,
                      businessType: data.businessType ?? undefined,
                      currency: data.currency ?? "CDF",
                      phone: data.phone,
                      address: data.address,
                      ownerName: data.ownerName,
                      updatedAt: now,
                    },
                  })
                  .catch(() => {});
              } else {
                await prisma.store
                  .create({
                    data: {
                      id: data.id,
                      tenantId,
                      name: data.name || "Boutique Principale",
                      businessType: data.businessType ?? undefined,
                      currency: data.currency || "CDF",
                      phone: data.phone,
                      address: data.address,
                      ownerName: data.ownerName,
                      createdAt: new Date(data.createdAt || now),
                      updatedAt: now,
                    },
                  })
                  .catch(() => {});
              }
            }
            syncedIds.push(id);
          } else if (entity === "user" && (action === "CREATE" || action === "UPDATE")) {
            if (!isOwnerOrManager) {
              failedIds.push({ id, error: "Accès refusé : rôle Propriétaire ou Gérant requis" });
              continue;
            }

            const requestedRole = data.role || "CASHIER";
            if (requestedRole === "OWNER" && !isOwner) {
              failedIds.push({ id, error: "Seul un Propriétaire peut attribuer le rôle OWNER" });
              continue;
            }

            if (data.id) {
              try {
                let existingUser = await prisma.user.findUnique({
                  where: { id: data.id },
                  select: { id: true, tenantId: true, role: true },
                });

                if (existingUser && existingUser.tenantId !== tenantId) {
                  failedIds.push({ id, error: "Accès refusé (utilisateur externe)" });
                  continue;
                }

                if (!existingUser && (data.phone || data.email)) {
                  existingUser = await prisma.user.findFirst({
                    where: {
                      tenantId,
                      OR: [
                        ...(data.phone ? [{ phone: data.phone }] : []),
                        ...(data.email ? [{ email: data.email }] : []),
                      ],
                    },
                    select: { id: true, tenantId: true, role: true },
                  });
                }

                if (existingUser && existingUser.role === "OWNER" && !isOwner) {
                  failedIds.push({ id, error: "Seul un Propriétaire peut modifier un compte OWNER" });
                  continue;
                }

                const safePin = data.pinCode
                  ? String(data.pinCode).startsWith("pbkdf2:")
                    ? data.pinCode
                    : hashPinCode(String(data.pinCode))
                  : undefined;

                if (existingUser) {
                  await prisma.user.updateMany({
                    where: { id: existingUser.id, tenantId },
                    data: {
                      name: data.name || "Membre",
                      phone: data.phone || undefined,
                      email: data.email || undefined,
                      ...(safePin ? { pinCode: safePin } : {}),
                      role: requestedRole,
                      isActive: data.isActive !== undefined ? data.isActive : true,
                      updatedAt: now,
                    },
                  });
                } else {
                  await prisma.user.create({
                    data: {
                      id: data.id,
                      tenantId,
                      name: data.name || "Membre",
                      phone: data.phone || undefined,
                      email: data.email || undefined,
                      pinCode: safePin || hashPinCode("0000"),
                      role: requestedRole,
                      isActive: data.isActive !== undefined ? data.isActive : true,
                      createdAt: new Date(data.createdAt || now),
                      updatedAt: now,
                    },
                  });
                }
              } catch (userUpsertErr: any) {
                console.warn("[Sync User Upsert Warning]:", userUpsertErr?.message);
                failedIds.push({ id, error: userUpsertErr?.message || "Erreur utilisateur" });
                continue;
              }
            }
            syncedIds.push(id);
          } else if (entity === "user" && action === "DELETE") {
            if (!isOwnerOrManager) {
              failedIds.push({ id, error: "Accès refusé : rôle Propriétaire ou Gérant requis" });
              continue;
            }
            if (data.id) {
              const targetUser = await prisma.user.findFirst({
                where: { id: data.id, tenantId },
                select: { id: true, role: true },
              });
              if (targetUser) {
                if (targetUser.role === "OWNER" && !isOwner) {
                  failedIds.push({ id, error: "Seul un Propriétaire peut supprimer un compte OWNER" });
                  continue;
                }
                await prisma.user.deleteMany({ where: { id: data.id, tenantId } });
              }
            }
            syncedIds.push(id);
          } else {
            // For other local entities (expense, stock_transfer, cash_closing, etc.), mark as synced
            syncedIds.push(id);
          }
        } catch (itemErr: any) {
          failedIds.push({
            id: mutation.id,
            error: itemErr.message || "Erreur de traitement de la mutation",
          });
        }
      }
    } else {
      for (const m of mutations) {
        syncedIds.push(m.id);
      }
    }

    // Pull updates for this specific authenticated Tenant (never returning pinCode/passwordHash)
    let updates: any = {};
    if (isDbConnected && tenantId) {
      try {
        const pullSince = lastPulledAt ? new Date(new Date(lastPulledAt).getTime() - 5 * 60 * 1000) : new Date(0);
        const [updatedProducts, updatedCustomers, updatedSales, updatedPayments, updatedTenant, updatedStores, updatedUsers] =
          await Promise.all([
            prisma.product.findMany({
              where: { tenantId, updatedAt: { gt: pullSince } },
            }),
            prisma.customer.findMany({
              where: { tenantId, updatedAt: { gt: pullSince } },
            }),
            prisma.sale.findMany({
              where: { tenantId, updatedAt: { gt: pullSince } },
              take: 500,
              orderBy: { createdAt: "desc" },
              include: {
                items: {
                  include: {
                    product: { select: { name: true } },
                  },
                },
              },
            }),
            prisma.debtPayment.findMany({
              where: { tenantId, updatedAt: { gt: pullSince } },
              take: 200,
              orderBy: { createdAt: "desc" },
            }),
            prisma.tenant.findUnique({
              where: { id: tenantId },
            }),
            prisma.store.findMany({
              where: { tenantId },
            }),
            prisma.user.findMany({
              where: { tenantId, ...(lastPulledAt ? { updatedAt: { gt: new Date(new Date(lastPulledAt).getTime() - 10000) } } : {}) },
              select: {
                id: true,
                tenantId: true,
                name: true,
                phone: true,
                email: true,
                role: true,
                isActive: true,
                createdAt: true,
                updatedAt: true,
              },
            }),
          ]);

        updates = {
          tenant: updatedTenant ? {
            ...updatedTenant,
            createdAt: updatedTenant.createdAt.toISOString(),
            updatedAt: updatedTenant.updatedAt.toISOString(),
            planExpiresAt: updatedTenant.planExpiresAt ? updatedTenant.planExpiresAt.toISOString() : undefined,
          } as any : undefined,
          stores: updatedStores ? updatedStores.map((s) => ({
            ...s,
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
          })) : undefined,
          users: updatedUsers ? updatedUsers.map((u) => ({
            ...u,
            createdAt: u.createdAt.toISOString(),
            updatedAt: u.updatedAt.toISOString(),
          })) : undefined,
          products: updatedProducts.map((p) => ({
            ...p,
            createdAt: p.createdAt.toISOString(),
            updatedAt: p.updatedAt.toISOString(),
          })),
          customers: updatedCustomers.map((c) => ({
            ...c,
            createdAt: c.createdAt.toISOString(),
            updatedAt: c.updatedAt.toISOString(),
          })),
          sales: updatedSales.map((s: any) => ({
            ...s,
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
            items: s.items?.map((it: any) => ({
              id: it.id,
              saleId: it.saleId,
              productId: it.productId,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              costPrice: it.costPrice,
              productName: it.product?.name || it.productName || "Article",
              createdAt: it.createdAt.toISOString(),
            })),
          })),
          debtPayments: updatedPayments.map((dp) => ({
            ...dp,
            createdAt: dp.createdAt.toISOString(),
            updatedAt: dp.updatedAt.toISOString(),
          })),
        };
      } catch (pullErr) {
        console.warn("Pull queries failed:", pullErr);
      }
    }

    const responsePayload: SyncPushResponse & { refreshedToken?: string } = {
      success: true,
      syncedIds,
      failedIds: failedIds.length > 0 ? failedIds : undefined,
      serverTime: now.toISOString(),
      updates: Object.keys(updates).length > 0 ? updates : undefined,
      refreshedToken,
    };

    return NextResponse.json(responsePayload);
  } catch (error: any) {
    console.error("API SaaS /api/v1/sync Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || "Erreur interne lors de la synchronisation",
      },
      { status: 500 }
    );
  }
}
