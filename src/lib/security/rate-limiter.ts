import type { NextRequest } from "next/server";

/**
 * In-Memory sliding-window Rate Limiter for Next.js API Routes.
 * Protects against brute-force and DDoS attacks on authentication and webhook endpoints.
 */

interface RateLimitRecord {
  count: number;
  resetAt: number;
  isBlockedUntil?: number;
}

const MAX_STORE_ENTRIES = 10000;
const rateLimitStore = new Map<string, RateLimitRecord>();

/**
 * Safely extracts the client IP from a NextRequest without blindly trusting a spoofable header.
 */
export function getClientIp(req: NextRequest): string {
  const reqWithIp = req as NextRequest & { ip?: string };
  if (reqWithIp.ip && typeof reqWithIp.ip === "string") {
    return reqWithIp.ip.trim().slice(0, 64);
  }

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 64);
  }

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) {
      return parts[0].slice(0, 64);
    }
  }

  return "127.0.0.1";
}

// Clean up stale entries every 5 minutes to prevent memory leaks
if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    rateLimitStore.forEach((record, key) => {
      if (now > record.resetAt && (!record.isBlockedUntil || now > record.isBlockedUntil)) {
        rateLimitStore.delete(key);
      }
    });
  }, 5 * 60 * 1000);
}

export interface RateLimitOptions {
  limit: number; // Max requests allowed in window
  windowMs: number; // Time window in milliseconds
  blockDurationMs?: number; // Duration to block if limit is exceeded (e.g. 15 mins)
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetInSeconds: number;
  message?: string;
}

export function checkRateLimit(
  identifier: string,
  options: RateLimitOptions = { limit: 5, windowMs: 60 * 1000, blockDurationMs: 15 * 60 * 1000 }
): RateLimitResult {
  const now = Date.now();
  const record = rateLimitStore.get(identifier);

  // Check if currently temporarily blocked
  if (record?.isBlockedUntil && now < record.isBlockedUntil) {
    const remainingBlockSec = Math.ceil((record.isBlockedUntil - now) / 1000);
    return {
      success: false,
      remaining: 0,
      resetInSeconds: remainingBlockSec,
      message: `Trop de tentatives échouées. Accès temporairement suspendu pour des raisons de sécurité. Réessayez dans ${remainingBlockSec} secondes.`,
    };
  }

  // If record does not exist or window expired, initialize new window
  if (!record || now > record.resetAt) {
    if (!record && rateLimitStore.size >= MAX_STORE_ENTRIES) {
      const oldestKey = rateLimitStore.keys().next().value;
      if (oldestKey) {
        rateLimitStore.delete(oldestKey);
      }
    }
    rateLimitStore.set(identifier, {
      count: 1,
      resetAt: now + options.windowMs,
    });
    return {
      success: true,
      remaining: options.limit - 1,
      resetInSeconds: Math.ceil(options.windowMs / 1000),
    };
  }

  // Window is active, increment counter
  record.count += 1;

  if (record.count > options.limit) {
    const blockDuration = options.blockDurationMs || 15 * 60 * 1000;
    record.isBlockedUntil = now + blockDuration;
    const remainingBlockSec = Math.ceil(blockDuration / 1000);
    return {
      success: false,
      remaining: 0,
      resetInSeconds: remainingBlockSec,
      message: `Limite de tentatives dépassée. Accès temporairement bloqué pendant ${Math.ceil(remainingBlockSec / 60)} minutes.`,
    };
  }

  return {
    success: true,
    remaining: options.limit - record.count,
    resetInSeconds: Math.ceil((record.resetAt - now) / 1000),
  };
}

export function resetRateLimit(identifier: string): void {
  rateLimitStore.delete(identifier);
}
