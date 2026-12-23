import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";
import {
  getAffiliateDashboardData,
  getOrCreateAffiliate,
} from "@/lib/services/affiliate-service";
import type { PaymentMethod } from "@/lib/shared/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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

    const tenantId = session.tenantId;
    const userId = session.userId;
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://globalpos.africa").replace(/\/+$/, "");

    const data = await getAffiliateDashboardData(tenantId, userId, baseUrl);

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error: any) {
    console.error("[Affiliate GET API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de la récupération des données d'affiliation" },
      { status: 500 }
    );
  }
}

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
        { success: false, error: "Accès refusé : seul le Propriétaire peut modifier les coordonnées de paiement" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { payoutPhone, payoutPaymentMethod } = body;

    const affiliate = await getOrCreateAffiliate(session.tenantId);

    const updated = await prisma.affiliate.update({
      where: { id: affiliate.id },
      data: {
        payoutPhone: payoutPhone !== undefined ? String(payoutPhone).trim() : undefined,
        payoutPaymentMethod: (payoutPaymentMethod as PaymentMethod) || undefined,
        updatedAt: new Date(),
      },
    });

    return NextResponse.json({
      success: true,
      message: "Coordonnées de paiement des commissions mises à jour !",
      affiliate: updated,
    });
  } catch (error: any) {
    console.error("[Affiliate POST API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de la mise à jour du profil affilié" },
      { status: 500 }
    );
  }
}
