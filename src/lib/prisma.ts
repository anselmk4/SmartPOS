import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Ensures the Prisma connection pool has sufficient capacity and timeout
 * to handle concurrent API/dashboard requests without hitting P2024 pool timeouts.
 */
function buildPooledDatabaseUrl(): string | undefined {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) return undefined;

  try {
    const url = new URL(rawUrl);

    const currentLimit = Number(url.searchParams.get("connection_limit") || "0");
    if (!currentLimit || currentLimit < 10) {
      url.searchParams.set("connection_limit", "10");
    }

    const currentTimeout = Number(url.searchParams.get("pool_timeout") || "0");
    if (!currentTimeout || currentTimeout < 30) {
      url.searchParams.set("pool_timeout", "30");
    }

    if (
      (url.hostname.includes("pooler.supabase.com") || url.port === "6543") &&
      !url.searchParams.has("pgbouncer")
    ) {
      url.searchParams.set("pgbouncer", "true");
    }

    return url.toString();
  } catch {
    return rawUrl;
  }
}

const datasourceUrl = buildPooledDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

globalForPrisma.prisma = prisma;
