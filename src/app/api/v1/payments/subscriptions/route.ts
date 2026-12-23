import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET: List all subscriptions and payment logs for the authenticated tenant
export async function GET(req: NextRequest) {
  try {
    const token = extractRequestToken(req);
    const session = verifySessionToken(token);
    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Non autorisé : session valide requise" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const requestedTenantId = searchParams.get("tenantId");
    const tenantId =
      session.role === "SUPER_ADMIN" && requestedTenantId ? requestedTenantId : session.tenantId;

    if (requestedTenantId && session.role !== "SUPER_ADMIN" && requestedTenantId !== session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Accès refusé à cette organisation" },
        { status: 403 }
      );
    }

    const subscriptions = await prisma.subscription.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        plan: true,
        planStatus: true,
        planExpiresAt: true,
        currency: true,
        countryCode: true,
      },
    });

    return NextResponse.json({
      success: true,
      tenant,
      subscriptions,
    });
  } catch (error: any) {
    console.error("[Subscriptions API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de la récupération de l'historique" },
      { status: 500 }
    );
  }
}
