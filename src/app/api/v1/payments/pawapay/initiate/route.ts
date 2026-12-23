import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { initiatePawaPayDeposit } from "@/lib/payments/pawapay-client";
import {
  getCountryPaymentConfig,
  formatToMsisdn,
  PLAN_PRICES,
} from "@/lib/payments/pawapay-config";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limiter";
import type { SubscriptionPlan, PaymentMethod } from "@/lib/shared/types";
import crypto from "crypto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rate = checkRateLimit(`pawapay-init:${ip}`, {
      limit: 10,
      windowMs: 10 * 60 * 1000,
      blockDurationMs: 15 * 60 * 1000,
    });
    if (!rate.success) {
      return NextResponse.json(
        { success: false, error: rate.message || "Trop de demandes de paiement. Réessayez plus tard." },
        { status: 429 }
      );
    }

    const token = extractRequestToken(req);
    const session = verifySessionToken(token);
    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Non autorisé : session valide requise pour initier un paiement" },
        { status: 401 }
      );
    }

    if (session.role !== "OWNER" && session.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, error: "Accès refusé : seul le Propriétaire peut souscrire un abonnement" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      plan = "PRO",
      billingCycle = "monthly",
      currency = "CDF",
      countryCode = "CD",
      operator = "MPESA",
      rawPhoneNumber,
    } = body;

    const tenantId =
      session.role === "SUPER_ADMIN" && body.tenantId ? body.tenantId : session.tenantId;

    if (!tenantId) {
      return NextResponse.json(
        { success: false, error: "Identifiant de boutique (tenantId) manquant" },
        { status: 400 }
      );
    }

    if (!rawPhoneNumber || String(rawPhoneNumber).trim().length < 4) {
      return NextResponse.json(
        { success: false, error: "Veuillez saisir un numéro de téléphone valide" },
        { status: 400 }
      );
    }

    const allowedPlans: SubscriptionPlan[] = ["BASIC", "PRO", "BUSINESS"];
    const planKey = allowedPlans.includes(plan as SubscriptionPlan)
      ? (plan as SubscriptionPlan)
      : "PRO";

    const isAnnual = billingCycle === "annual";
    const durationDays = isAnnual ? 365 : 30;

    const countryConfig = getCountryPaymentConfig(countryCode);
    const selectedOp =
      countryConfig.operators.find((o) => o.id === operator) || countryConfig.operators[0];
    const msisdn = formatToMsisdn(countryConfig.callingCode, String(rawPhoneNumber));

    // Calculate authoritative plan amount server-side
    const baseAmount =
      PLAN_PRICES[planKey]?.[currency] ?? (currency === "USD" ? 11 : 30000);
    const expectedAmount = isAnnual ? baseAmount * 10 : baseAmount;

    // Generate valid UUID v4 for PawaPay deposit
    const depositId = crypto.randomUUID();
    const now = new Date();
    const periodEnd = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    // Initiate payment with PawaPay v2
    const pawaRes = await initiatePawaPayDeposit({
      depositId,
      amount: expectedAmount,
      currency,
      country: countryConfig.pawapayCountry,
      correspondent: selectedOp.correspondent,
      phoneNumber: msisdn,
      metadata: {
        tenantId,
        plan: planKey,
        billingCycle: isAnnual ? "annual" : "monthly",
      },
    });

    if (pawaRes.status === "FAILED" || pawaRes.status === "REJECTED") {
      return NextResponse.json(
        {
          success: false,
          error: pawaRes.error || "Le paiement Mobile Money a été rejeté. Veuillez vérifier votre numéro.",
        },
        { status: 400 }
      );
    }

    // Record authoritative pending/active Subscription linked to (depositId, tenantId, plan, expectedAmount, currency)
    await prisma.subscription.create({
      data: {
        tenantId,
        plan: planKey,
        amount: expectedAmount,
        currency,
        paymentMethod: selectedOp.id as PaymentMethod,
        paymentStatus: pawaRes.status === "COMPLETED" ? "ACTIVE" : "TRIAL",
        transactionId: pawaRes.pawapayReference || depositId,
        periodStart: now,
        periodEnd,
      },
    });

    // If completed immediately
    if (pawaRes.status === "COMPLETED") {
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          plan: planKey,
          planStatus: "ACTIVE",
          planExpiresAt: periodEnd,
          updatedAt: now,
        },
      });

      return NextResponse.json({
        success: true,
        activated: true,
        isSimulated: false,
        plan: planKey,
        planStatus: "ACTIVE",
        planExpiresAt: periodEnd.toISOString(),
        transactionId: pawaRes.pawapayReference || depositId,
        message: `Félicitations ! Votre forfait ${planKey} est désormais actif pour ${durationDays} jours.`,
      });
    }

    // Asynchronous USSD Push (ACCEPTED or SUBMITTED)
    return NextResponse.json({
      success: true,
      activated: false,
      isSimulated: false,
      depositId,
      transactionId: pawaRes.pawapayReference || depositId,
      status: pawaRes.status,
      message: pawaRes.message || "Demande de paiement envoyée. Veuillez valider le code PIN sur votre téléphone.",
    });
  } catch (error: any) {
    console.error("[PawaPay Initiate Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur interne lors du traitement du paiement" },
      { status: 500 }
    );
  }
}
