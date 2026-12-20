import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifySessionToken } from "@/lib/security/jwt";
import { checkRateLimit } from "@/lib/security/rate-limiter";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

const DEFAULT_USD_TO_CDF_RATE = Number(process.env.DEFAULT_USD_TO_CDF_RATE || 2850);

function normalizeImageUrl(url: string | null | undefined, origin: string): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  const base = (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/$/, "");
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}

/**
 * GET /api/sync/pull?since=<ISO>&storeId=<UUID>
 * Incremental delta pull based on `updatedAt` for Flutter Drift local database.
 */
export async function GET(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
    const rate = checkRateLimit(`sync-pull:${ip}`, {
      limit: 120,
      windowMs: 60 * 1000,
    });
    if (!rate.success) {
      return NextResponse.json({ success: false, error: rate.message }, { status: 429 });
    }

    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "") || req.cookies.get("kuettu_session_token")?.value || "";
    const session = verifySessionToken(token);

    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Token d'authentification invalide ou expiré" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const sinceParam = searchParams.get("since");
    const storeIdParam = searchParams.get("storeId") || session.storeId;

    // 10-second clock-skew safety buffer
    const pullSince = sinceParam
      ? new Date(Math.max(0, new Date(sinceParam).getTime() - 10_000))
      : new Date(0);

    const tenantId = session.tenantId;
    const origin = req.nextUrl.origin;

    const [tenant, stores, users, products, customers, sales, debtPayments] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId } }),
      prisma.store.findMany({ where: { tenantId } }),
      prisma.user.findMany({
        where: { tenantId, updatedAt: { gt: pullSince } },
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
      prisma.product.findMany({
        where: {
          tenantId,
          ...(storeIdParam ? { storeId: storeIdParam } : {}),
          updatedAt: { gt: pullSince },
        },
        orderBy: { updatedAt: "asc" },
      }),
      prisma.customer.findMany({
        where: {
          tenantId,
          ...(storeIdParam ? { storeId: storeIdParam } : {}),
          updatedAt: { gt: pullSince },
        },
        orderBy: { updatedAt: "asc" },
      }),
      prisma.sale.findMany({
        where: {
          tenantId,
          ...(storeIdParam ? { storeId: storeIdParam } : {}),
          updatedAt: { gt: pullSince },
        },
        take: 500,
        orderBy: { createdAt: "desc" },
        include: {
          items: {
            include: { product: { select: { name: true } } },
          },
        },
      }),
      prisma.debtPayment.findMany({
        where: {
          tenantId,
          ...(storeIdParam ? { storeId: storeIdParam } : {}),
          updatedAt: { gt: pullSince },
        },
        take: 250,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      success: true,
      serverTime: new Date().toISOString(),
      exchangeRateUsdToCdf: DEFAULT_USD_TO_CDF_RATE,
      changes: {
        tenant: tenant
          ? {
              ...tenant,
              planExpiresAt: tenant.planExpiresAt?.toISOString() ?? null,
              createdAt: tenant.createdAt.toISOString(),
              updatedAt: tenant.updatedAt.toISOString(),
            }
          : null,
        stores: stores.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        })),
        users: users.map((u) => ({
          ...u,
          createdAt: u.createdAt.toISOString(),
          updatedAt: u.updatedAt.toISOString(),
        })),
        products: products.map((p) => ({
          ...p,
          imageUrl: normalizeImageUrl(p.imageUrl, origin),
          createdAt: p.createdAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
        })),
        customers: customers.map((c) => ({
          ...c,
          createdAt: c.createdAt.toISOString(),
          updatedAt: c.updatedAt.toISOString(),
        })),
        sales: sales.map((s) => ({
          ...s,
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
          items: s.items.map((it) => ({
            id: it.id,
            saleId: it.saleId,
            productId: it.productId,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            costPrice: it.costPrice,
            productName: it.product?.name ?? "Article",
            createdAt: it.createdAt.toISOString(),
          })),
        })),
        debtPayments: debtPayments.map((dp) => ({
          ...dp,
          createdAt: dp.createdAt.toISOString(),
          updatedAt: dp.updatedAt.toISOString(),
        })),
      },
    });
  } catch (error: any) {
    console.error("[Sync Pull Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors du pull de synchronisation" },
      { status: 500 }
    );
  }
}
