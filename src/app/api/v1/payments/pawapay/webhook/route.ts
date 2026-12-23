import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPawaPayDepositStatus } from "@/lib/payments/pawapay-client";
import { PLAN_PRICES } from "@/lib/payments/pawapay-config";
import { sendPaymentNotificationEmail } from "@/lib/services/email-service";
import { handlePaymentConversion } from "@/lib/services/affiliate-service";
import type { SubscriptionPlan, PaymentMethod } from "@/lib/shared/types";
import crypto from "crypto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function mapProviderToPaymentMethod(providerOrOp?: string | null): PaymentMethod {
  if (!providerOrOp) return "MPESA";
  const p = providerOrOp.toUpperCase();

  if (p.includes("AIRTEL")) return "AIRTEL_MONEY";
  if (p.includes("ORANGE")) return "ORANGE_MONEY";
  if (p.includes("AFRICELL") || p.includes("AFRIMONEY")) return "AFRIMONEY";
  if (p.includes("WAVE")) return "WAVE";
  if (p.includes("MTN")) return "MTN_MOMO";
  if (p.includes("MOOV")) return "MOOV_MONEY";
  if (p.includes("MPESA") || p.includes("VODACOM")) return "MPESA";
  if (p.includes("ILLICO")) return "ILLICOCASH";

  return (providerOrOp as PaymentMethod) || "MPESA";
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signatureHeader = req.headers.get("x-pawapay-signature") || req.headers.get("authorization");
    const secret = process.env.PAWAPAY_WEBHOOK_SECRET;
    const isProduction = process.env.NODE_ENV === "production";

    // 1. Mandatory Signature Verification in production (and whenever secret is configured)
    if (!secret && isProduction) {
      return NextResponse.json(
        { received: false, error: "Configuration webhook PawaPay manquante sur le serveur" },
        { status: 500 }
      );
    }

    if (secret) {
      if (!signatureHeader) {
        return NextResponse.json(
          { received: false, error: "Signature webhook PawaPay manquante" },
          { status: 401 }
        );
      }

      const expectedHmac = crypto
        .createHmac("sha256", secret)
        .update(rawBody)
        .digest("hex");

      const cleanProvided = signatureHeader.replace(/^Bearer\s+/i, "").replace(/^sha256=/i, "").trim();
      const provBuffer = Buffer.from(cleanProvided);
      const expBuffer = Buffer.from(expectedHmac);
      const secretBuffer = Buffer.from(secret);

      const isValidHmac =
        provBuffer.length === expBuffer.length && crypto.timingSafeEqual(provBuffer, expBuffer);
      const isValidBearer =
        provBuffer.length === secretBuffer.length && crypto.timingSafeEqual(provBuffer, secretBuffer);

      if (!isValidHmac && !isValidBearer) {
        return NextResponse.json(
          { received: false, error: "Signature webhook PawaPay invalide" },
          { status: 401 }
        );
      }
    }

    const body = JSON.parse(rawBody);
    const { depositId, payoutId, refundId, checkoutId, paymentId, status, metadata, customData, event } = body;
    const transactionId = depositId || payoutId || refundId || checkoutId || paymentId || body.id;

    if (!transactionId) {
      return NextResponse.json({ received: false, error: "Identifiant de transaction manquant" }, { status: 400 });
    }

    // Look up stored pending subscription first — it is the authoritative source of tenantId, plan, and amount
    const existingSub = await prisma.subscription.findFirst({
      where: { transactionId },
    });

    let tenantId = existingSub?.tenantId || metadata?.tenantId || customData?.tenantId;
    let plan = (existingSub?.plan || metadata?.plan || customData?.plan || "PRO") as SubscriptionPlan;

    if (!existingSub && Array.isArray(metadata)) {
      for (const item of metadata) {
        if (item.tenantId) tenantId = item.tenantId;
        if (item.plan) plan = item.plan as SubscriptionPlan;
        if (item.name === "tenantId" || item.fieldName === "tenantId") tenantId = item.value || item.fieldValue;
        if (item.name === "plan" || item.fieldName === "plan") plan = (item.value || item.fieldValue) as SubscriptionPlan;
      }
    }

    let currentStatus = String(status || event || "").toUpperCase();
    let verifiedAmount: number | null = null;
    let verifiedCurrency: string | null = null;
    let verifiedRaw: any = null;

    // 2. Direct Server-Side Verification against PawaPay official API (never fall back to caller status in production)
    const targetDepositId = depositId || transactionId;
    if (targetDepositId) {
      try {
        const verified = await checkPawaPayDepositStatus(targetDepositId);
        if (verified.status && verified.status !== "UNKNOWN") {
          currentStatus = verified.status.toUpperCase();
          verifiedAmount = verified.amount !== undefined ? Number(verified.amount) : null;
          verifiedCurrency = verified.currency || null;
          verifiedRaw = verified.raw;
        } else if (isProduction) {
          return NextResponse.json(
            { received: false, error: "Impossible de vérifier la transaction auprès de PawaPay" },
            { status: 400 }
          );
        }
      } catch (verErr: any) {
        console.warn("[PawaPay Webhook] Direct re-query failed:", verErr.message);
        if (isProduction) {
          return NextResponse.json(
            { received: false, error: "Échec de vérification auprès de l'API PawaPay" },
            { status: 502 }
          );
        }
      }
    }

    const detectedProvider =
      verifiedRaw?.data?.payer?.accountDetails?.provider ||
      verifiedRaw?.payer?.accountDetails?.provider ||
      body.payer?.accountDetails?.provider ||
      body.correspondent ||
      body.provider;
    const paymentMethod = mapProviderToPaymentMethod(detectedProvider);

    if (tenantId) {
      const now = new Date();
      const durationMs = existingSub
        ? Math.max(
            30 * 24 * 60 * 60 * 1000,
            new Date(existingSub.periodEnd).getTime() - new Date(existingSub.periodStart).getTime()
          )
        : 30 * 24 * 60 * 60 * 1000;
      const periodEnd = new Date(now.getTime() + durationMs);

      if (currentStatus === "COMPLETED" || currentStatus === "SUCCESS" || currentStatus === "DEPOSIT_COMPLETED") {
        const payCurrency = verifiedCurrency || existingSub?.currency || body.currency || "CDF";
        const expectedAmount = existingSub?.amount ?? (PLAN_PRICES[plan]?.[payCurrency] ?? 0);
        const payAmount = verifiedAmount !== null && !isNaN(verifiedAmount) ? verifiedAmount : Number(body.amount || 0);

        if (expectedAmount > 0 && payAmount < expectedAmount * 0.99) {
          return NextResponse.json(
            { received: false, error: "Montant confirmé inférieur au tarif du forfait" },
            { status: 400 }
          );
        }

        const alreadyActive = existingSub?.paymentStatus === "ACTIVE";

        const updatedTenant = await prisma.tenant.update({
          where: { id: tenantId },
          data: {
            plan,
            planStatus: "ACTIVE",
            planExpiresAt: alreadyActive && existingSub ? existingSub.periodEnd : periodEnd,
            updatedAt: now,
          },
          include: { users: true, stores: true },
        });

        if (existingSub) {
          if (!alreadyActive) {
            await prisma.subscription.update({
              where: { id: existingSub.id },
              data: {
                paymentStatus: "ACTIVE",
                paymentMethod,
                periodStart: now,
                periodEnd,
              },
            });
          }
        } else {
          await prisma.subscription.create({
            data: {
              tenantId,
              plan,
              amount: payAmount,
              currency: payCurrency,
              paymentMethod,
              paymentStatus: "ACTIVE",
              transactionId,
              periodStart: now,
              periodEnd,
            },
          });
        }

        if (!alreadyActive) {
          handlePaymentConversion(tenantId, payAmount, transactionId).catch((affErr) => {
            console.warn("[PawaPay Webhook] Affiliate conversion processing note:", affErr.message);
          });

          const ownerEmail = updatedTenant.users?.find((u) => u.role === "OWNER")?.email || updatedTenant.users?.[0]?.email;
          sendPaymentNotificationEmail({
            tenantName: updatedTenant.name,
            storeName: updatedTenant.stores?.[0]?.name,
            customerEmail: ownerEmail,
            amount: payAmount,
            currency: payCurrency,
            paymentMethod,
            transactionId,
            plan,
            periodEnd,
            notes: `Paiement PawaPay Mobile Money confirmé via Webhook (${detectedProvider || paymentMethod})`,
          }).catch((emailErr) => {
            console.error("[PawaPay Webhook] Failed to send payment notification email:", emailErr);
          });
        }
      } else if (
        currentStatus === "FAILED" ||
        currentStatus === "REJECTED" ||
        currentStatus === "EXPIRED" ||
        currentStatus === "CANCELLED"
      ) {
        await prisma.subscription.updateMany({
          where: {
            tenantId,
            transactionId,
          },
          data: {
            paymentStatus: "PAST_DUE",
          },
        });
      }
    }

    return NextResponse.json({
      received: true,
      processedStatus: currentStatus,
      paymentMethod,
      transactionId,
    });
  } catch (error: any) {
    console.error("[PawaPay Webhook Error]:", error);
    return NextResponse.json(
      { received: false, error: error.message },
      { status: 500 }
    );
  }
}
