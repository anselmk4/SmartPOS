import { NextRequest, NextResponse } from "next/server";
import { verifyRegistrationOtp } from "@/lib/services/otp-service";
import { checkRateLimit, resetRateLimit, getClientIp } from "@/lib/security/rate-limiter";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const body = await req.json();
    const { identifier, code } = body;

    if (!identifier || !code) {
      return NextResponse.json(
        { success: false, error: "Identifiant (téléphone/email) et code de confirmation à 6 chiffres requis" },
        { status: 400 }
      );
    }

    const cleanIdentifier = String(identifier).trim().toLowerCase();
    const rateKey = `verify-otp:${ip}:${cleanIdentifier}`;
    const rateLimit = checkRateLimit(rateKey, {
      limit: 5,
      windowMs: 5 * 60 * 1000,
      blockDurationMs: 15 * 60 * 1000,
    });

    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: rateLimit.message },
        { status: 429 }
      );
    }

    const cleanCode = code.toString().trim();
    if (cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
      return NextResponse.json(
        { success: false, error: "Le code de confirmation doit comporter exactement 6 chiffres" },
        { status: 400 }
      );
    }

    const result = await verifyRegistrationOtp(identifier, cleanCode);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Code invalide ou expiré" },
        { status: 400 }
      );
    }

    resetRateLimit(rateKey);

    const safeUser = result.user
      ? {
          id: result.user.id,
          tenantId: result.user.tenantId,
          name: result.user.name,
          phone: result.user.phone,
          email: result.user.email,
          role: result.user.role,
          isActive: result.user.isActive,
          createdAt: result.user.createdAt,
          updatedAt: result.user.updatedAt,
        }
      : undefined;

    const response = NextResponse.json({
      success: true,
      token: result.token,
      tenant: result.tenant,
      user: safeUser,
      stores: result.stores,
      message: "Commerce confirmé et activé avec succès !",
    });

    if (result.token) {
      response.cookies.set("kuettu_session_token", result.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 30 * 24 * 60 * 60,
        path: "/",
      });
    }

    return response;
  } catch (error: any) {
    console.error("[Auth Verify OTP API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de la vérification du code" },
      { status: 500 }
    );
  }
}
