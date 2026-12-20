import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifySessionToken } from "@/lib/security/jwt";
import { verifyPinCode } from "@/lib/security/password";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DeleteAccountSchema = z.object({
  secret: z.string().min(1, "Mot de passe ou PIN requis pour confirmer la suppression"),
  reason: z.string().max(500).optional(),
});

/**
 * POST /api/v1/mobile/auth/delete-account
 * Compliant with Apple App Store Guideline 5.1.1(v) & Google Play Data Deletion Policy.
 * - If the user is a Cashier/Manager/Waiter: permanently deletes their user record.
 * - If the user is the sole OWNER of a Tenant: permanently deletes the Tenant and cascades all data.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const session = verifySessionToken(token);

    if (!session || !session.userId || !session.tenantId) {
      return NextResponse.json(
        { success: false, error: "Authentification requise" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = DeleteAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Confirmation par PIN ou mot de passe obligatoire" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      include: { tenant: true },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Utilisateur introuvable" },
        { status: 404 }
      );
    }

    const isVerified =
      verifyPinCode(parsed.data.secret, user.passwordHash) ||
      verifyPinCode(parsed.data.secret, user.pinCode);

    if (!isVerified) {
      return NextResponse.json(
        { success: false, error: "Code PIN ou mot de passe incorrect" },
        { status: 401 }
      );
    }

    if (user.role === "OWNER") {
      const otherOwners = await prisma.user.count({
        where: {
          tenantId: user.tenantId,
          role: "OWNER",
          id: { not: user.id },
          isActive: true,
        },
      });

      if (otherOwners === 0) {
        // Cascade delete the entire tenant organization
        await prisma.tenant.delete({
          where: { id: user.tenantId },
        });
        return NextResponse.json({
          success: true,
          scope: "TENANT_DELETED",
          message: "Votre compte et toutes les données de votre organisation ont été définitivement supprimés.",
        });
      }
    }

    await prisma.user.delete({
      where: { id: user.id },
    });

    return NextResponse.json({
      success: true,
      scope: "USER_DELETED",
      message: "Votre compte utilisateur a été définitivement supprimé.",
    });
  } catch (error: any) {
    console.error("[Mobile Delete Account Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors de la suppression du compte" },
      { status: 500 }
    );
  }
}
