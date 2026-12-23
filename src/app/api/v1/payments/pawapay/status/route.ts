import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPawaPayDepositStatus } from "@/lib/payments/pawapay-client";
import { sendPaymentNotificationEmail } from "@/lib/services/email-service";
import { handlePaymentConversion } from "@/lib/services/affiliate-service";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";
import type { PaymentMethod } from "@/lib/shared/types";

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
    const token = extractRequestToken(req);
    const session = verifySessionToken(token);
    if (!session || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Non autorisé : session valide requise" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const depositId = searchParams.get("depositId");
    const operatorParam = searchParams.get("operator");

    if (!depositId) {
      return NextResponse.json(
        { success: false, error: "Identifiant de dépôt (depositId) manquant" },
        { status: 400 }
      );
    }

    const existingSub = await prisma.subscription.findFirst({
      where: { transactionId: depositId },
    });

    if (!existingSub) {
      return NextResponse.json(
        { success: false, error: "Transaction introuvable" },
        { status: 404 }
      );
    }

    if (session.role !== "SUPER_ADMIN" && existingSub.tenantId !== session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Accès refusé à cette transaction" },
        { status: 403 }
      );
    }

    const tenantId = existingSub.tenantId;
    const plan = existingSub.plan;

    const checkRes = await checkPawaPayDepositStatus(depositId);
    const status = String(checkRes.status || "").toUpperCase();

    const detectedProvider =
      checkRes.raw?.data?.payer?.accountDetails?.provider ||
      checkRes.raw?.payer?.accountDetails?.provider ||
      checkRes.raw?.data?.correspondent ||
      checkRes.raw?.correspondent ||
      operatorParam;

    const paymentMethod = mapProviderToPaymentMethod(detectedProvider);
    const now = new Date();
    const durationMs = Math.max(
      30 * 24 * 60 * 60 * 1000,
      new Date(existingSub.periodEnd).getTime() - new Date(existingSub.periodStart).getTime()
    );
    const periodEnd = new Date(now.getTime() + durationMs);

    // If completed / success
    if (status === "COMPLETED" || status === "SUCCESS") {
      const payAmount = Number(checkRes.amount || checkRes.raw?.data?.amount || 0);
      const payCurrency = checkRes.currency || checkRes.raw?.data?.currency || existingSub.currency;

      if (existingSub.amount > 0 && payAmount < existingSub.amount * 0.99) {
        return NextResponse.json(
          {
            success: false,
            completed: false,
            failed: true,
            error: "Le montant payé ne correspond pas au tarif du forfait sélectionné.",
          },
          { status: 400 }
        );
      }

      const alreadyActive = existingSub.paymentStatus === "ACTIVE";

      const updatedTenant = await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          plan,
          planStatus: "ACTIVE",
          planExpiresAt: alreadyActive ? existingSub.periodEnd : periodEnd,
          updatedAt: now,
        },
        include: { users: true, stores: true },
      });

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

        handlePaymentConversion(tenantId, payAmount || existingSub.amount, depositId).catch((affErr) => {
          console.warn("[PawaPay Status] Affiliate conversion processing note:", affErr.message);
        });

        const ownerEmail = updatedTenant.users?.find((u) => u.role === "OWNER")?.email || updatedTenant.users?.[0]?.email;
        sendPaymentNotificationEmail({
          tenantName: updatedTenant.name,
          storeName: updatedTenant.stores?.[0]?.name,
          customerEmail: ownerEmail,
          amount: payAmount || existingSub.amount,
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

      return NextResponse.json({
        success: true,
        completed: true,
        failed: false,
        status,
        paymentMethod,
        planExpiresAt: (alreadyActive ? existingSub.periodEnd : periodEnd).toISOString(),
        message: `Paiement Mobile Money confirmé ! Forfait ${plan} activé avec succès.`,
      });
    }

    // If failed / rejected
    if (status === "FAILED" || status === "REJECTED" || status === "EXPIRED") {
      await prisma.subscription.updateMany({
        where: {
          id: existingSub.id,
          tenantId,
        },
        data: {
          paymentStatus: "PAST_DUE",
        },
      });

      return NextResponse.json({
        success: false,
        completed: false,
        failed: true,
        status,
        error: checkRes.error || "Le paiement Mobile Money a été rejeté ou a expiré sur votre mobile.",
      });
    }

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
