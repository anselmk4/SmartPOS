import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createAccessToken,
  createRefreshToken,
  verifySessionToken,
} from "@/lib/security/jwt";
import { verifyPinCode, hashPinCode, isHashedPin } from "@/lib/security/password";
import { checkRateLimit, resetRateLimit, getClientIp } from "@/lib/security/rate-limiter";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PinSwitchSchema = z.object({
  pinCode: z.string().length(4, "Le PIN doit contenir exactement 4 chiffres"),
  userId: z.string().uuid().optional(),
  storeId: z.string().uuid().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const session = verifySessionToken(token);

    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Non autorisé" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = PinSwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Code PIN à 4 chiffres requis" },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const rateKey = `pin-switch:${ip}:${session.tenantId}:${parsed.data.userId || "any"}`;
    const rate = checkRateLimit(rateKey, {
      limit: 5,
      windowMs: 5 * 60 * 1000,
      blockDurationMs: 15 * 60 * 1000,
    });
    if (!rate.success) {
      return NextResponse.json(
        { success: false, error: rate.message },
        { status: 429 }
      );
    }

    if (parsed.data.storeId) {
      const ownedStore = await prisma.store.findFirst({
        where: { id: parsed.data.storeId, tenantId: session.tenantId },
        select: { id: true },
      });
      if (!ownedStore) {
        return NextResponse.json(
          { success: false, error: "Boutique non autorisée pour cette organisation" },
          { status: 403 }
        );
      }
    }

    const candidates = parsed.data.userId
      ? await prisma.user.findMany({
          where: {
            id: parsed.data.userId,
            tenantId: session.tenantId,
            isActive: true,
          },
        })
      : await prisma.user.findMany({
          where: {
            tenantId: session.tenantId,
            isActive: true,
          },
        });

    const matched = candidates.find((u) => verifyPinCode(parsed.data.pinCode, u.pinCode));

    if (!matched) {
      return NextResponse.json(
        { success: false, error: "Code PIN incorrect" },
        { status: 401 }
      );
    }

    resetRateLimit(rateKey);

    await prisma.user.update({
      where: { id: matched.id },
      data: {
        lastLoginAt: new Date(),
        ...(!isHashedPin(matched.pinCode) ? { pinCode: hashPinCode(parsed.data.pinCode) } : {}),
      },
    });

    const nextPayload = {
      userId: matched.id,
      tenantId: matched.tenantId,
      role: matched.role,
      phone: matched.phone || undefined,
      storeId: parsed.data.storeId || session.storeId,
    };

    return NextResponse.json({
      success: true,
      accessToken: createAccessToken(nextPayload),
      refreshToken: createRefreshToken(nextPayload),
      expiresIn: 900,
      user: {
        id: matched.id,
        tenantId: matched.tenantId,
        name: matched.name,
        phone: matched.phone,
        email: matched.email,
        role: matched.role,
        isActive: matched.isActive,
      },
    });
  } catch (error: any) {
    console.error("[Mobile PIN Switch Error]:", error);
    return NextResponse.json(
      { success: false, error: "Erreur lors du changement de caissier" },
      { status: 500 }
    );
  }
}
