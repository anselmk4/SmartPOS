import { NextRequest, NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabase/supabase-client";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limiter";
import { extractRequestToken, verifySessionToken } from "@/lib/security/jwt";
import { verifySuperAdmin } from "@/lib/admin/admin-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BUCKET_NAME = "smartpos-media";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);

    // Mandatory authentication (Merchant session OR Super Admin)
    const token = extractRequestToken(req);
    const session = token ? verifySessionToken(token) : null;
    const superAdmin = verifySuperAdmin(req);

    if ((!session || !session.tenantId) && !superAdmin.authenticated) {
      return NextResponse.json(
        { success: false, error: "Non autorisé : session valide requise pour téléverser un fichier" },
        { status: 401 }
      );
    }

    const tenantPrefix = superAdmin.authenticated && !session ? "admin" : session!.tenantId;

    // Rate Limit: 40 uploads per minute per IP
    const rateLimit = checkRateLimit(`upload:${ip}:${tenantPrefix}`, {
      limit: 40,
      windowMs: 60 * 1000,
      blockDurationMs: 10 * 60 * 1000,
    });

    if (!rateLimit.success) {
      return NextResponse.json(
        { success: false, error: rateLimit.message },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { base64Data, fileName, folder = "products" } = body;

    const ALLOWED_FOLDERS = ["products", "stores", "avatars", "receipts", "logos", "branding", "expenses"];
    const safeFolder = ALLOWED_FOLDERS.includes(String(folder || "").trim().toLowerCase())
      ? String(folder).trim().toLowerCase()
      : "products";

    if (!base64Data) {
      return NextResponse.json(
        { success: false, error: "Données de fichier manquantes (base64Data requis)" },
        { status: 400 }
      );
    }

    const supabase = getServiceSupabase();

    // Check if bucket exists, create if not
    try {
      const { data: buckets } = await supabase.storage.listBuckets();
      const bucketExists = buckets?.some((b) => b.name === BUCKET_NAME);
      if (!bucketExists) {
        await supabase.storage.createBucket(BUCKET_NAME, {
          public: true,
          fileSizeLimit: 10 * 1024 * 1024, // 10MB
          allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
        });
      }
    } catch {
      // Ignore if already created or permission constrained
    }

    // Convert Base64 data to Buffer
    let pureBase64 = base64Data;
    const matches = base64Data.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (matches && matches.length === 3) {
      pureBase64 = matches[2];
    }

    // Enforce 10MB max file size limit
    const buffer = Buffer.from(pureBase64, "base64");
    if (buffer.length > 10 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "Fichier trop volumineux (Taille maximale autorisée : 10 Mo)" },
        { status: 400 }
      );
    }

    // Validate real image magic bytes (JPEG: FF D8 FF, PNG: 89 50 4E 47, WEBP: 52 49 46 46)
    // Note: SVG excluded to prevent Stored XSS attack vectors
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isWebp = buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46;

    if (!isJpeg && !isPng && !isWebp) {
      return NextResponse.json(
        { success: false, error: "Format non autorisé. Seules les images réelles (JPG, PNG, WEBP) sont acceptées pour des raisons de sécurité." },
        { status: 400 }
      );
    }

    // Force extension to match detected magic bytes (never trust user-supplied extension)
    const ext = isPng ? "png" : isWebp ? "webp" : "jpg";
    const baseName = fileName
      ? String(fileName)
          .replace(/\.[^/.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]/g, "_")
          .slice(0, 60)
      : Math.random().toString(36).substring(2, 9);
    const safeFileName = `${Date.now()}-${baseName || "img"}.${ext}`;

    const safeTenantPrefix = tenantPrefix.replace(/[^a-zA-Z0-9_-]/g, "");
    const filePath = `${safeTenantPrefix}/${safeFolder}/${safeFileName}`;

    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, buffer, {
        contentType: isPng ? "image/png" : isWebp ? "image/webp" : "image/jpeg",
        upsert: true,
      });

    if (uploadError) {
      console.warn("[Supabase Storage] Upload warning:", uploadError.message);
      return NextResponse.json({
        success: true,
        url: base64Data,
        storageFallback: true,
        message: "Enregistré en mode local/base64",
      });
    }

    // Get public URL
    const { data: publicUrlData } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(uploadData.path);

    return NextResponse.json({
      success: true,
      url: publicUrlData.publicUrl,
      path: uploadData.path,
    });
  } catch (error: any) {
    console.error("[Storage Upload API Error]:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur lors du téléversement" },
      { status: 500 }
    );
  }
}
