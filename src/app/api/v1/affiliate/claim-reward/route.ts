import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";
import { applyFreeSubscriptionMonth } from "@/lib/services/affiliate-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const token = extractRequestToken(req);
    const session = verifySessionToken(token);

    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Non autorisé : session valide requise" },
        { status: 401 }
      );
    }

    if (session.role !== "OWNER" && session.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, error: "Accès refusé : seul le Propriétaire peut réclamer une récompense" },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { rewardId } = body;

    // Strictly look up affiliate belonging to the authenticated tenant
    const affiliate = await prisma.affiliate.findUnique({
      where: { tenantId: session.tenantId },
    });

    if (!affiliate) {
      return NextResponse.json(
        { success: false, error: "Profil affilié introuvable pour votre organisation." },
        { status: 404 }
      );
    }

    const result = await applyFreeSubscriptionMonth(affiliate.id, rewardId);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      newPlanExpiresAt: result.newPlanExpiresAt?.toISOString(),
    });
  } catch (error: any) {
    console.error("[Claim Reward API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de l'application de la récompense" },
      { status: 500 }
    );
  }
}
