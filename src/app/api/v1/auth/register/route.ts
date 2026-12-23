import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { SubscriptionPlan } from "@/lib/shared/types";
import { hashPinCode } from "@/lib/security/password";
import { triggerRegistrationOtp } from "@/lib/services/otp-service";
import { getSystemVerificationConfig } from "@/lib/services/system-settings";
import { createSessionToken, verifyCaptchaToken } from "@/lib/security/jwt";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limiter";
import { linkReferralSignup, getOrCreateAffiliate } from "@/lib/services/affiliate-service";
import crypto from "crypto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`register:${ip}`, {
      limit: 5,
      windowMs: 15 * 60 * 1000,
      blockDurationMs: 30 * 60 * 1000,
    });

    if (!rate.success) {
      return NextResponse.json(
        { success: false, error: rate.message || "Trop de tentatives d'inscription. Réessayez plus tard." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(req.url);
    const body = await req.json();
    const {
      storeName,
      ownerName,
      phone,
      email,
      address,
      businessType,
      countryCode = "CD",
      currency = "CDF",
      pinCode = "1234",
      plan = "FREE",
      referralCode,
      ref,
      deviceFingerprint,
      captchaToken,
      captchaAnswer,
      honeypot,
    } = body;

    const incomingRefCode = referralCode || ref || searchParams.get("ref") || searchParams.get("referralCode");

    // 1. Anti-Bot Honeypot validation
    if (honeypot && String(honeypot).trim().length > 0) {
      return NextResponse.json(
        { success: false, error: "Requête automatisée rejetée par la sécurité anti-bot." },
        { status: 400 }
      );
    }

    // 2. Mandatory server-signed Anti-Bot Captcha validation
    if (!captchaToken || captchaAnswer === undefined || !verifyCaptchaToken(captchaToken, captchaAnswer)) {
      return NextResponse.json(
        { success: false, error: "La vérification anti-robot est manquante, expirée ou incorrecte." },
        { status: 400 }
      );
    }

    if (!storeName || !ownerName || !phone) {
      return NextResponse.json(
        { success: false, error: "Nom de boutique, nom du propriétaire et téléphone requis" },
        { status: 400 }
      );
    }

    const cleanPhone = phone.trim();
    const cleanEmail = email ? email.trim().toLowerCase() : null;

    // Verify if a merchant already exists with this phone number to prevent account hijacking
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: cleanPhone },
          ...(cleanEmail ? [{ email: cleanEmail }] : []),
        ],
      },
      include: { tenant: true },
    });

    if (existingUser && existingUser.isActive) {
      return NextResponse.json(
        {
          success: false,
          error: "Un compte marchand existe déjà avec ce numéro ou cet email. Veuillez vous connecter avec votre code PIN ou utiliser 'Code PIN oublié'.",
        },
        { status: 409 }
      );
    }

    const now = new Date();
    // Free plan is strictly limited to 7 days trial
    const freeTrialMs = 7 * 24 * 60 * 60 * 1000;
    const periodEnd = new Date(now.getTime() + (plan === "FREE" ? freeTrialMs : 30 * 24 * 60 * 60 * 1000));

    const config = await getSystemVerificationConfig();
    const requiresVerification = config.verificationMethod !== "DISABLED";

    // NEVER trust client-supplied tenantId/storeId/userId.
    // Reuse IDs ONLY when updating an existing inactive account matched by phone/email.
    const isExistingInactive = Boolean(existingUser && !existingUser.isActive);
    const targetTenantId = isExistingInactive ? existingUser!.tenantId : crypto.randomUUID();

    const existingStore = isExistingInactive
      ? await prisma.store.findFirst({
          where: { tenantId: targetTenantId },
          orderBy: { createdAt: "asc" },
        })
      : null;
    const targetStoreId = existingStore?.id || crypto.randomUUID();
    const targetUserId = isExistingInactive ? existingUser!.id : crypto.randomUUID();

    // 1. Create or update Tenant (Always starts with FREE plan until paid subscription is processed)
    const cleanSlug = `${storeName.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${Date.now().toString(36)}`;
    const cleanBusinessType = businessType ? String(businessType).trim() : undefined;

    const tenant = isExistingInactive
      ? await prisma.tenant.update({
          where: { id: targetTenantId },
          data: {
            name: storeName.trim(),
            phone: cleanPhone,
            businessType: cleanBusinessType,
            countryCode,
            currency,
            plan: "FREE",
            planStatus: requiresVerification ? "TRIAL" : "ACTIVE",
            planExpiresAt: periodEnd,
            isActive: !requiresVerification,
            updatedAt: now,
          },
        })
      : await prisma.tenant.create({
          data: {
            id: targetTenantId,
            name: storeName.trim(),
            slug: cleanSlug,
            phone: cleanPhone,
            businessType: cleanBusinessType,
            countryCode,
            currency,
            plan: "FREE",
            planStatus: requiresVerification ? "TRIAL" : "ACTIVE",
            planExpiresAt: periodEnd,
            isActive: !requiresVerification,
            createdAt: now,
            updatedAt: now,
          },
        });

    // 2. Create or update Store
    const store = existingStore
      ? await prisma.store.update({
          where: { id: targetStoreId },
          data: {
            name: storeName.trim(),
            businessType: cleanBusinessType,
            currency,
            phone: cleanPhone,
            address: address ? address.trim() : undefined,
            ownerName: ownerName.trim(),
            updatedAt: now,
          },
        })
      : await prisma.store.create({
          data: {
            id: targetStoreId,
            tenantId: tenant.id,
            name: storeName.trim(),
            businessType: cleanBusinessType,
            currency,
            phone: cleanPhone,
            address: address ? address.trim() : undefined,
            ownerName: ownerName.trim(),
            createdAt: now,
            updatedAt: now,
          },
        });

    // 3. Create or update Owner User with hashed PIN
    const hashedPin = pinCode ? hashPinCode(pinCode.trim()) : hashPinCode("1234");
    const user = isExistingInactive
      ? await prisma.user.update({
          where: { id: targetUserId },
          data: {
            name: ownerName.trim(),
            phone: cleanPhone,
            email: cleanEmail,
            pinCode: hashedPin,
            role: "OWNER",
            isActive: !requiresVerification,
            updatedAt: now,
          },
        })
      : await prisma.user.create({
          data: {
            id: targetUserId,
            tenantId: tenant.id,
            name: ownerName.trim(),
            phone: cleanPhone,
            email: cleanEmail,
            pinCode: hashedPin,
            role: "OWNER",
            isActive: !requiresVerification,
            createdAt: now,
            updatedAt: now,
          },
        });

    // 4. Link to Referrer Affiliate if referral code was provided
    if (incomingRefCode) {
      await linkReferralSignup({
        referralCode: String(incomingRefCode).trim(),
        referredTenantId: tenant.id,
        referredUserId: user.id,
        signupIp: ip,
        deviceFingerprint: deviceFingerprint ? String(deviceFingerprint) : undefined,
        phone: cleanPhone,
        email: cleanEmail || undefined,
      }).catch((refErr) => {
        console.warn("[Register API] Referral linking note:", refErr.message);
      });
    }

    // 5. Initialize own Affiliate Profile for the new merchant
    await getOrCreateAffiliate(tenant.id, user.id, storeName).catch((affErr) => {
      console.warn("[Register API] Initializing affiliate profile note:", affErr.message);
    });

    // 6. Trigger OTP verification (SMS Twilio / Supabase Email)
    let otpData = null;
    let token: string | undefined = undefined;

    if (requiresVerification) {
      otpData = await triggerRegistrationOtp({
        tenantId: tenant.id,
        userId: user.id,
        phone: phone.trim(),
        email: email ? email.trim() : null,
        storeName: storeName.trim(),
        ownerName: ownerName.trim(),
      });
    } else {
      token = createSessionToken({
        userId: user.id,
        tenantId: tenant.id,
        role: user.role,
      });
    }

    const safeUser = {
      id: user.id,
      tenantId: user.tenantId,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    const response = NextResponse.json({
      success: true,
      requiresVerification,
      verificationMethod: config.verificationMethod,
      otp: otpData,
      token,
      tenant,
      store,
      user: safeUser,
      message: requiresVerification
        ? `Code de confirmation envoyé par ${config.verificationMethod === "EMAIL" ? "e-mail" : "SMS"}.`
        : `Boutique "${storeName}" créée avec succès !`,
    });

    if (token) {
      response.cookies.set("kuettu_session_token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 30 * 24 * 60 * 60,
        path: "/",
      });
    }

    return response;
  } catch (error: any) {
    console.error("[Auth Register API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de la création du compte sur le serveur" },
      { status: 500 }
    );
  }
}
