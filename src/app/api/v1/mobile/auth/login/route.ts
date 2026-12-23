import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, resetRateLimit, getClientIp } from "@/lib/security/rate-limiter";
import { createAccessToken, createRefreshToken } from "@/lib/security/jwt";
import { verifyPinCode, hashPinCode, isHashedPin } from "@/lib/security/password";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MobileLoginSchema = z.object({
  identifier: z.string().min(1, "Email ou téléphone requis"),
  secret: z.string().min(1, "Mot de passe ou code PIN requis"),
  deviceId: z.string().optional(),
});

const DEFAULT_USD_TO_CDF_RATE = Number(process.env.DEFAULT_USD_TO_CDF_RATE || 2850);

function toAbsoluteUrl(url: string | null | undefined, origin: string): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  const cleanOrigin = (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/$/, "");
  return `${cleanOrigin}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = MobileLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Identifiants invalides",
          details: parsed.error.format(),
        },
        { status: 400 }
      );
    }

    const cleanInput = parsed.data.identifier.trim();
    const cleanDigits = cleanInput.replace(/\D/g, "");
    const cleanSecret = parsed.data.secret.trim();

    const rateKey = `mobile-login:${ip}:${cleanDigits || cleanInput.toLowerCase()}`;
    const rate = checkRateLimit(rateKey, {
      limit: 8,
      windowMs: 2 * 60 * 1000,
      blockDurationMs: 15 * 60 * 1000,
    });

    if (!rate.success) {
      return NextResponse.json({ success: false, error: rate.message }, { status: 429 });
    }

    const searchFilters: any[] = [
      { email: { equals: cleanInput, mode: "insensitive" } },
      { phone: { equals: cleanInput } },
    ];
    if (cleanDigits.length >= 6) {
      searchFilters.push({ phone: { equals: `+${cleanDigits}` } });
      searchFilters.push({ phone: { equals: cleanDigits } });
      if (cleanDigits.length >= 9) {
        searchFilters.push({ phone: { contains: cleanDigits.slice(-9) } });
      }
    }

    const candidates = await prisma.user.findMany({
      where: { OR: searchFilters },
      include: { tenant: true },
    });

    if (candidates.length === 0) {
      return NextResponse.json(
        { success: false, error: "Aucun compte trouvé avec cet email ou numéro." },
        { status: 404 }
      );
    }

    const matchedUser = candidates.find(
      (u) => verifyPinCode(cleanSecret, u.passwordHash) || verifyPinCode(cleanSecret, u.pinCode)
    );

    if (!matchedUser) {
      return NextResponse.json(
        {
          success: false,
          error: "Mot de passe ou code PIN incorrect",
          remainingAttempts: rate.remaining,
        },
        { status: 401 }
      );
    }

    if (!matchedUser.isActive || !matchedUser.tenant?.isActive) {
      return NextResponse.json(
        {
          success: false,
          error: "Compte ou boutique non activé. Contactez le support Global POS.",
        },
        { status: 403 }
      );
    }

    await prisma.user.update({
      where: { id: matchedUser.id },
      data: {
        lastLoginAt: new Date(),
        ...(verifyPinCode(cleanSecret, matchedUser.pinCode) && !isHashedPin(matchedUser.pinCode)
          ? { pinCode: hashPinCode(cleanSecret) }
          : {}),
      },
    });

    const [stores, users] = await Promise.all([
      prisma.store.findMany({
        where: { tenantId: matchedUser.tenantId },
        orderBy: { createdAt: "asc" },
      }),
      prisma.user.findMany({
        where: { tenantId: matchedUser.tenantId, isActive: true },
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

    const defaultStoreId = stores[0]?.id;
    const tokenPayload = {
      userId: matchedUser.id,
      tenantId: matchedUser.tenantId,
      role: matchedUser.role,
      phone: matchedUser.phone || undefined,
      storeId: defaultStoreId,
    };

    const accessToken = createAccessToken(tokenPayload);
    const refreshToken = createRefreshToken(tokenPayload);

    resetRateLimit(rateKey);

    return NextResponse.json({
      success: true,
      accessToken,
      refreshToken,
      expiresIn: 900, // 15 minutes
      exchangeRateUsdToCdf: DEFAULT_USD_TO_CDF_RATE,
      user: {
        id: matchedUser.id,
        tenantId: matchedUser.tenantId,
        name: matchedUser.name,
        phone: matchedUser.phone,
        email: matchedUser.email,
        role: matchedUser.role,
        isActive: matchedUser.isActive,
      },
      tenant: matchedUser.tenant,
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
      serverTime: new Date().toISOString(),
      baseMediaUrl: toAbsoluteUrl("/", req.nextUrl.origin),
    });
  } catch (error: any) {
    console.error("[Mobile Login Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur interne de connexion mobile" },
      { status: 500 }
    );
  }
}
