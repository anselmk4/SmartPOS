import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SyncPushRequestSchema } from "@/lib/shared/schemas";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limiter";
import type { StockDeltaPayload } from "@/lib/shared/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const VALID_PAYMENT_METHODS = new Set([
  "CASH",
  "MPESA",
  "AIRTEL_MONEY",
  "ORANGE_MONEY",
  "AFRIMONEY",
  "ILLICOCASH",
  "EQUITY_BCDC",
  "PEPELE_MOBILE",
  "WAVE",
  "MTN_MOMO",
  "MOOV_MONEY",
  "CREDIT",
  "CARD",
  "MIXED",
]);

/**
 * POST /api/sync/push
 * Idempotent batch push of offline mutations from Flutter SyncQueue into PostgreSQL.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`sync-push:${ip}`, {
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!rate.success) {
      return NextResponse.json({ success: false, error: rate.message }, { status: 429 });
    }

    const token = extractRequestToken(req);
    const session = verifySessionToken(token);

    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Token d'authentification invalide ou expiré" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = SyncPushRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Payload de push invalide",
          details: parsed.error.format(),
        },
        { status: 400 }
      );
    }

    const tenantId = session.tenantId;
    const storeId = parsed.data.storeId;

    // Verify storeId belongs to authenticated tenant
    if (storeId) {
      const ownedStore = await prisma.store.findFirst({
        where: { id: storeId, tenantId },
        select: { id: true },
      });
      if (!ownedStore) {
        return NextResponse.json(
          { success: false, error: "Boutique non autorisée pour cette organisation" },
          { status: 403 }
        );
      }
    }

    const now = new Date();
    const syncedIds: string[] = [];
    const failedIds: Array<{ id: string; error: string }> = [];

    for (const mutation of parsed.data.mutations) {
      try {
        const { id, entity, action, data } = mutation;

        if (entity === "product" && action === "STOCK_DELTA") {
          const payload = data as StockDeltaPayload;
          await prisma.product.updateMany({
            where: { id: payload.productId, tenantId },
            data: {
              stockQuantity: { increment: Number(payload.deltaQuantity || 0) },
              isSynced: true,
              updatedAt: now,
            },
          });
          syncedIds.push(id);
        } else if (entity === "product" && (action === "CREATE" || action === "UPDATE")) {
          const existingProduct = data?.id
            ? await prisma.product.findUnique({ where: { id: data.id }, select: { tenantId: true } })
            : null;
          if (existingProduct && existingProduct.tenantId !== tenantId) {
            failedIds.push({ id, error: "Accès refusé (ressource externe)" });
            continue;
          }

          let targetStoreId = storeId;
          if (data.storeId && data.storeId !== storeId) {
            const owned = await prisma.store.findFirst({ where: { id: data.storeId, tenantId }, select: { id: true } });
            if (!owned) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }
            targetStoreId = data.storeId;
          }

          await prisma.product.upsert({
            where: { id: data.id },
            update: {
              name: data.name ?? undefined,
              unitPrice: data.unitPrice !== undefined ? Math.max(0, Number(data.unitPrice)) : undefined,
              costPrice: data.costPrice !== undefined ? Math.max(0, Number(data.costPrice)) : undefined,
              stockQuantity: data.stockQuantity !== undefined ? Number(data.stockQuantity) : undefined,
              minStockAlert: data.minStockAlert !== undefined ? Number(data.minStockAlert) : undefined,
              category: data.category ?? undefined,
              barcode: data.barcode ?? undefined,
              imageUrl: data.imageUrl ?? undefined,
              isSynced: true,
              updatedAt: now,
            },
            create: {
              id: data.id,
              tenantId,
              storeId: targetStoreId,
              name: data.name || "Article",
              unitPrice: Math.max(0, Number(data.unitPrice || 0)),
              costPrice: Math.max(0, Number(data.costPrice || 0)),
              stockQuantity: Number(data.stockQuantity || 0),
              minStockAlert: Number(data.minStockAlert ?? 5),
              category: data.category || "Général",
              barcode: data.barcode || null,
              imageUrl: data.imageUrl || null,
              isSynced: true,
              createdAt: data.createdAt ? new Date(data.createdAt) : now,
              updatedAt: now,
            },
          });
          syncedIds.push(id);
        } else if (entity === "product" && action === "DELETE") {
          if (data?.id) {
            await prisma.product.deleteMany({ where: { id: data.id, tenantId } });
          }
          syncedIds.push(id);
        } else if (entity === "customer" && (action === "CREATE" || action === "UPDATE")) {
          const existingCustomer = data?.id
            ? await prisma.customer.findUnique({ where: { id: data.id }, select: { tenantId: true } })
            : null;
          if (existingCustomer && existingCustomer.tenantId !== tenantId) {
            failedIds.push({ id, error: "Accès refusé (ressource externe)" });
            continue;
          }

          let targetStoreId = storeId;
          if (data.storeId && data.storeId !== storeId) {
            const owned = await prisma.store.findFirst({ where: { id: data.storeId, tenantId }, select: { id: true } });
            if (!owned) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }
            targetStoreId = data.storeId;
          }

          await prisma.customer.upsert({
            where: { id: data.id },
            update: {
              name: data.name ?? undefined,
              phone: data.phone ?? undefined,
              currentDebtBalance:
                data.currentDebtBalance !== undefined
                  ? Math.max(0, Number(data.currentDebtBalance))
                  : undefined,
              isSynced: true,
              updatedAt: now,
            },
            create: {
              id: data.id,
              tenantId,
              storeId: targetStoreId,
              name: data.name || "Client",
              phone: data.phone || null,
              currentDebtBalance: Math.max(0, Number(data.currentDebtBalance || 0)),
              isSynced: true,
              createdAt: data.createdAt ? new Date(data.createdAt) : now,
              updatedAt: now,
            },
          });
          syncedIds.push(id);
        } else if (entity === "sale" && action === "CREATE") {
          const existingSale = data?.id
            ? await prisma.sale.findUnique({ where: { id: data.id }, select: { tenantId: true } })
            : null;
          if (existingSale && existingSale.tenantId !== tenantId) {
            failedIds.push({ id, error: "Accès refusé (ressource externe)" });
            continue;
          }

          let targetStoreId = storeId;
          if (data.storeId && data.storeId !== storeId) {
            const owned = await prisma.store.findFirst({ where: { id: data.storeId, tenantId }, select: { id: true } });
            if (!owned) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }
            targetStoreId = data.storeId;
          }

          const paymentMethod = VALID_PAYMENT_METHODS.has(data.paymentMethod)
            ? data.paymentMethod
            : "CASH";

          const validItems = Array.isArray(data.items)
            ? data.items
                .filter((it: any) => it?.productId)
                .map((it: any) => ({
                  id: it.id || undefined,
                  productId: it.productId,
                  quantity: Number(it.quantity || 1),
                  unitPrice: Math.max(0, Number(it.unitPrice || 0)),
                  costPrice: Math.max(0, Number(it.costPrice || 0)),
                  createdAt: it.createdAt ? new Date(it.createdAt) : now,
                }))
            : [];

          await prisma.sale.upsert({
            where: { id: data.id },
            update: {
              status: data.status || "COMPLETED",
              notes: data.notes ?? undefined,
              isSynced: true,
              updatedAt: now,
            },
            create: {
              id: data.id,
              tenantId,
              storeId: targetStoreId,
              customerId: data.customerId || null,
              userId: data.userId || session.userId || null,
              totalAmount: Math.max(0, Number(data.totalAmount || 0)),
              amountPaid: Math.max(0, Number(data.amountPaid || 0)),
              debtAmount: Math.max(0, Number(data.debtAmount || 0)),
              paymentMethod,
              status: data.status || "COMPLETED",
              receiptNumber: data.receiptNumber || null,
              notes: data.notes || null,
              isSynced: true,
              createdAt: data.createdAt ? new Date(data.createdAt) : now,
              updatedAt: now,
              items: validItems.length > 0 ? { create: validItems } : undefined,
            },
          });
          syncedIds.push(id);
        } else if (entity === "debt_payment" && action === "CREATE") {
          const existingPayment = data?.id
            ? await prisma.debtPayment.findUnique({ where: { id: data.id }, select: { tenantId: true } })
            : null;
          if (existingPayment && existingPayment.tenantId !== tenantId) {
            failedIds.push({ id, error: "Accès refusé (ressource externe)" });
            continue;
          }

          let targetStoreId = storeId;
          if (data.storeId && data.storeId !== storeId) {
            const owned = await prisma.store.findFirst({ where: { id: data.storeId, tenantId }, select: { id: true } });
            if (!owned) {
              failedIds.push({ id, error: "Accès refusé (boutique externe)" });
              continue;
            }
            targetStoreId = data.storeId;
          }

          const paymentMethod = VALID_PAYMENT_METHODS.has(data.paymentMethod)
            ? data.paymentMethod
            : "CASH";

          await prisma.debtPayment.upsert({
            where: { id: data.id },
            update: { isSynced: true, updatedAt: now },
            create: {
              id: data.id,
              tenantId,
              storeId: targetStoreId,
              customerId: data.customerId,
              amount: Math.max(0, Number(data.amount || 0)),
              paymentMethod,
              notes: data.notes || null,
              isSynced: true,
              createdAt: data.createdAt ? new Date(data.createdAt) : now,
              updatedAt: now,
            },
          });
          syncedIds.push(id);
        } else {
          // Record audit log for Z-Report / cash_closing / local-only entities
          await prisma.syncLog
            .create({
              data: {
                tenantId,
                storeId: data?.storeId || storeId,
                entity,
                entityId: data?.id || id,
                action,
                status: "SYNCED",
                processedAt: now,
              },
            })
            .catch(() => {});
          syncedIds.push(id);
        }
      } catch (err: any) {
        failedIds.push({
          id: mutation.id,
          error: err?.message || "Erreur lors du traitement de la mutation",
        });
      }
    }

    return NextResponse.json({
      success: true,
      syncedIds,
      failedIds: failedIds.length > 0 ? failedIds : undefined,
      serverTime: now.toISOString(),
    });
  } catch (error: any) {
    console.error("[Sync Push Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors du push de synchronisation" },
      { status: 500 }
    );
  }
}
