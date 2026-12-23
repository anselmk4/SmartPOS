import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limiter";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const { searchParams } = new URL(req.url);
    const tenantId = searchParams.get("tenantId");

    const token = extractRequestToken(req);
    const session = verifySessionToken(token);

    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Authentification requise" },
        { status: 401 }
      );
    }

    const effectiveTenantId =
      session.role === "SUPER_ADMIN" && tenantId ? tenantId : session.tenantId;

    if (tenantId && session.role !== "SUPER_ADMIN" && tenantId !== session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Accès refusé à cette boutique" },
        { status: 403 }
      );
    }

    const rateLimit = checkRateLimit(`terminal-users:${ip}:${effectiveTenantId}`, {
      limit: 60,
      windowMs: 60 * 1000,
    });

    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: "Trop de requêtes, veuillez patienter." },
        { status: 429 }
      );
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: effectiveTenantId },
      include: {
        users: {
          where: { isActive: true },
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
          orderBy: [
            { role: "asc" },
            { name: "asc" },
          ],
        },
        stores: {
          select: {
            id: true,
            tenantId: true,
            name: true,
            businessType: true,
            currency: true,
            phone: true,
            address: true,
            ownerName: true,
          },
        },
      },
    });

    if (!tenant) {
      return NextResponse.json(
        { success: false, error: "Boutique non trouvée" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        phone: tenant.phone,
        businessType: tenant.businessType,
        currency: tenant.currency,
        isActive: tenant.isActive,
      },
      stores: tenant.stores,
      users: tenant.users,
    });
  } catch (error: any) {
    console.error("[API Terminal Users Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur serveur" },
      { status: 500 }
    );
  }
}
