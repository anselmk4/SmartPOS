import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createAccessToken,
  createRefreshToken,
  verifyRefreshToken,
} from "@/lib/security/jwt";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RefreshSchema = z.object({
  refreshToken: z.string().min(10, "Refresh token requis"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RefreshSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Refresh token manquant ou malformé" },
        { status: 400 }
      );
    }

    const payload = verifyRefreshToken(parsed.data.refreshToken);
    if (!payload || !payload.userId || !payload.tenantId) {
      return NextResponse.json(
        { success: false, error: "Session expirée, veuillez vous reconnecter" },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { tenant: true },
    });

    if (!user || !user.isActive || !user.tenant?.isActive) {
      return NextResponse.json(
        { success: false, error: "Compte désactivé ou introuvable" },
        { status: 403 }
      );
    }

    const nextPayload = {
      userId: user.id,
      tenantId: user.tenantId,
      role: user.role,
      phone: user.phone || undefined,
      storeId: payload.storeId,
    };

    return NextResponse.json({
      success: true,
      accessToken: createAccessToken(nextPayload),
      refreshToken: createRefreshToken(nextPayload),
      expiresIn: 900,
    });
  } catch (error: any) {
    console.error("[Mobile Refresh Error]:", error);
    return NextResponse.json(
      { success: false, error: "Erreur lors du renouvellement de session" },
      { status: 500 }
    );
  }
}
