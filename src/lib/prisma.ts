import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Configures the Prisma connection URL for Supabase Supavisor Transaction Mode (:6543)
 * in serverless environments (Vercel) without exhausting the shared pool.
 *
 * Key rules for Supavisor Transaction Mode:
 * - Keep `connection_limit` small per serverless instance (2 in prod, 5 in dev)
 *   so concurrent Lambdas don't exhaust the pool and trigger ECHECKOUTTIMEOUT.
 * - Always set `pgbouncer=true` and `statement_cache_size=0` to avoid prepared
 *   statement / `DEALLOCATE ALL` stalls in transaction pooling mode.
 */
function buildPooledDatabaseUrl(): string | undefined {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) return undefined;

  try {
    const url = new URL(rawUrl);
    const isSupavisorPooler =
      url.hostname.includes("pooler.supabase.com") || url.port === "6543";
    const isServerlessProd =
      process.env.VERCEL === "1" || process.env.NODE_ENV === "production";

    if (isSupavisorPooler) {
      url.searchParams.set("pgbouncer", "true");
      url.searchParams.set("statement_cache_size", "0");

      const maxSafeLimit = isServerlessProd ? 2 : 5;
      const currentLimit = Number(url.searchParams.get("connection_limit") || "0");
      if (!currentLimit || currentLimit > maxSafeLimit) {
        url.searchParams.set("connection_limit", String(maxSafeLimit));
      }
    } else if (!url.searchParams.has("connection_limit")) {
      url.searchParams.set("connection_limit", isServerlessProd ? "3" : "5");
    }

    if (!url.searchParams.has("pool_timeout")) {
      url.searchParams.set("pool_timeout", "20");
    }

    if (!url.searchParams.has("connect_timeout")) {
      url.searchParams.set("connect_timeout", "15");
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
