import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPawaPayDepositStatus } from "@/lib/payments/pawapay-client";
import { sendPaymentNotificationEmail } from "@/lib/services/email-service";
import { handlePaymentConversion } from "@/lib/services/affiliate-service";
import type { SubscriptionPlan, PaymentMethod } from "@/lib/shared/types";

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

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const depositId = searchParams.get("depositId");
    const tenantId = searchParams.get("tenantId");
    const plan = (searchParams.get("plan") || "PRO") as SubscriptionPlan;
    const operatorParam = searchParams.get("operator");

    if (!depositId) {
      return NextResponse.json(
        { success: false, error: "Identifiant de dépôt (depositId) manquant" },
        { status: 400 }
      );
    }

    const checkRes = await checkPawaPayDepositStatus(depositId);
    const status = String(checkRes.status || "").toUpperCase();

    // Detect actual provider from PawaPay response data or client param
    const detectedProvider =
      checkRes.raw?.data?.payer?.accountDetails?.provider ||
      checkRes.raw?.payer?.accountDetails?.provider ||
      checkRes.raw?.data?.correspondent ||
      checkRes.raw?.correspondent ||
      operatorParam;

    const paymentMethod = mapProviderToPaymentMethod(detectedProvider);

    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // If completed / success
    if (status === "COMPLETED" || status === "SUCCESS") {
      if (tenantId) {
        try {
          const updatedTenant = await prisma.tenant.update({
            where: { id: tenantId },
            data: {
              plan,
              planStatus: "ACTIVE",
              planExpiresAt: periodEnd,
              updatedAt: now,
            },
            include: { users: true, stores: true },
          });

          const payAmount = Number(checkRes.amount || checkRes.raw?.data?.amount || 0);
          const payCurrency = checkRes.currency || checkRes.raw?.data?.currency || updatedTenant.currency || "CDF";

          const existingSub = await prisma.subscription.findFirst({
            where: { transactionId: depositId },
          });

          const alreadyActive = existingSub?.paymentStatus === "ACTIVE";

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
                transactionId: depositId,
                periodStart: now,
                periodEnd,
              },
            });
          }

          if (!alreadyActive) {
            // Trigger Gamified Affiliate Conversion & Reward Calculation
            handlePaymentConversion(tenantId, payAmount, depositId).catch((affErr) => {
              console.warn("[PawaPay Status] Affiliate conversion processing note:", affErr.message);
            });

            // Send payment notification email to kuettusocial@gmail.com and CC info@kuettu.com
            const ownerEmail = updatedTenant.users?.find((u) => u.role === "OWNER")?.email || updatedTenant.users?.[0]?.email;
            sendPaymentNotificationEmail({
              tenantName: updatedTenant.name,
              storeName: updatedTenant.stores?.[0]?.name,
              customerEmail: ownerEmail,
              amount: payAmount,
              currency: payCurrency,
              paymentMethod,
              transactionId: depositId,
              plan,
              periodEnd,
              notes: `Paiement PawaPay Mobile Money confirmé via Vérification d'état (${detectedProvider || paymentMethod})`,
            }).catch((emailErr) => {
              console.error("[PawaPay Status] Failed to send payment notification email:", emailErr);
            });
          }
        } catch (dbErr: any) {
          console.warn("[PawaPay Status Check] DB update error:", dbErr.message);
        }
      }

      return NextResponse.json({
        success: true,
        completed: true,
        failed: false,
        status,
        paymentMethod,
        planExpiresAt: periodEnd.toISOString(),
        message: `Paiement Mobile Money confirmé ! Forfait ${plan} activé avec succès.`,
      });
    }

    // If failed / rejected
    if (status === "FAILED" || status === "REJECTED" || status === "EXPIRED") {
      if (tenantId) {
        try {
          await prisma.subscription.updateMany({
            where: {
              tenantId,
              transactionId: depositId,
            },
            data: {
              paymentStatus: "PAST_DUE",
            },
          });
        } catch (dbErr) {
          // ignore
        }
      }

      return NextResponse.json({
        success: false,
        completed: false,
        failed: true,
        status,
        error: checkRes.error || "Le paiement Mobile Money a été rejeté ou a expiré sur votre mobile.",
      });
    }

    // Still processing (SUBMITTED, ACCEPTED, IN_RECONCILIATION)
    return NextResponse.json({
      success: true,
      completed: false,
      failed: false,
      status,
      paymentMethod,
      message: "En attente de saisie de votre code PIN sur votre mobile...",
    });
  } catch (error: any) {
    console.error("[PawaPay Status API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de la vérification du paiement" },
      { status: 500 }
    );
  }
}
