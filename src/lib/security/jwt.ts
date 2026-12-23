import crypto from "crypto";
import type { NextRequest } from "next/server";

/**
 * Known legacy and development signing secrets for smooth token rotation
 */
const KNOWN_SECRETS = [
  process.env.JWT_SECRET,
  process.env.NEXTAUTH_SECRET,
].filter(Boolean) as string[];

let fallbackDevSecret: string | null = null;

/**
 * Retrieves the primary JWT signing secret.
 */
function getPrimaryJwtSecret(): string {
  const secret = process.env.JWT_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("[Security Critical] Variable JWT_SECRET ou NEXTAUTH_SECRET obligatoire en production.");
    }
    if (!fallbackDevSecret) {
      fallbackDevSecret = crypto.randomBytes(32).toString("hex");
    }
    return fallbackDevSecret;
  }
  return secret;
}

export interface SessionPayload {
  userId: string;
  tenantId: string;
  role: string;
  phone?: string;
  storeId?: string;
  tokenType?: "session" | "access" | "refresh";
  iat?: number;
  exp?: number;
}

/**
 * Helper to sign a JWT with custom TTL in seconds
 */
function signJwt(payload: SessionPayload, ttlSeconds: number): string {
  const secret = getPrimaryJwtSecret();
  const header = { alg: "HS256", typ: "JWT" };
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + ttlSeconds;

  const fullPayload = { ...payload, iat, exp };

  const encodedHeader = Buffer.from(JSON.stringify(header)).toString("base64url");
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload)).toString("base64url");

  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest("base64url");

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

/**
 * Creates a signed JWT session token (HS256) valid for 30 days (Web compatibility)
 */
export function createSessionToken(payload: SessionPayload): string {
  return signJwt({ ...payload, tokenType: "session" }, 30 * 24 * 60 * 60);
}

/**
 * Creates a short-lived Mobile Access Token (HS256) valid for 15 minutes
 */
export function createAccessToken(payload: SessionPayload): string {
  return signJwt({ ...payload, tokenType: "access" }, 15 * 60);
}

/**
 * Creates a long-lived Mobile Refresh Token (HS256) valid for 30 days
 */
export function createRefreshToken(payload: SessionPayload): string {
  return signJwt({ ...payload, tokenType: "refresh" }, 30 * 24 * 60 * 60);
}

/**
 * Verifies a Mobile Refresh Token specifically
 */
export function verifyRefreshToken(token: string): SessionPayload | null {
  const payload = verifyRawToken(token);
  if (!payload) return null;
  if (payload.tokenType !== "refresh") return null;
  return payload;
}

/**
 * Extracts a bearer or session cookie token from a NextRequest.
 */
export function extractRequestToken(req: NextRequest): string {
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.substring(7).trim();
    if (bearer) return bearer;
  }
  return req.cookies.get("kuettu_session_token")?.value || "";
}

/**
 * Signs a short-lived anti-bot math captcha token using HMAC-SHA256.
 */
export function signCaptchaToken(expected: number, ttlSeconds = 600): string {
  const secret = getPrimaryJwtSecret();
  const payload = {
    expected: Number(expected),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`captcha.${encodedPayload}`)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies a server-signed anti-bot captcha token and user answer.
 */
export function verifyCaptchaToken(token: string, answer: string | number | undefined | null): boolean {
  try {
    if (!token || typeof token !== "string" || answer === undefined || answer === null) {
      return false;
    }
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [encodedPayload, signature] = parts;

    const secret = getPrimaryJwtSecret();
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(`captcha.${encodedPayload}`)
      .digest("base64url");

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }

    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.expected !== "number" || typeof payload.exp !== "number" || now > payload.exp) {
      return false;
    }

    const userAns = parseInt(String(answer).trim(), 10);
    return !isNaN(userAns) && userAns === payload.expected;
  } catch {
    return false;
  }
}

/**
 * Helper to verify token with a specific secret
 */
function verifyTokenWithSecret(token: string, secret: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const [encodedHeader, encodedPayload, signature] = parts;

    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest("base64url");

    const sigBuffer = Buffer.from(signature);
    const expectedSigBuffer = Buffer.from(expectedSignature);

    if (sigBuffer.length !== expectedSigBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedSigBuffer)) {
      return null;
    }

    const payloadText = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const payload: SessionPayload = JSON.parse(payloadText);

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && now > payload.exp) {
      return null; // Expired
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Verifies any signed JWT without restricting tokenType (internal helper).
 */
function verifyRawToken(token: string): SessionPayload | null {
  if (!token || typeof token !== "string") return null;

  // 1. Try primary secret first
  const primarySecret = getPrimaryJwtSecret();
  const primaryResult = verifyTokenWithSecret(token, primarySecret);
  if (primaryResult) return primaryResult;

  // 2. Try rotation fallback secrets
  for (const secret of KNOWN_SECRETS) {
    if (secret !== primarySecret) {
      const result = verifyTokenWithSecret(token, secret);
      if (result) return result;
    }
  }

  return null;
}

/**
 * Verifies a signed JWT session/access token and returns the payload, or null if invalid/expired.
 * Rejects refresh tokens to prevent token-type confusion.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  const payload = verifyRawToken(token);
  if (!payload) return null;
  if (payload.tokenType === "refresh") return null;
  return payload;
}
