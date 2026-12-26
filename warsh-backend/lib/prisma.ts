import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { WarshPool } from "./warshPool";
import { readIntEnv } from "./env";

const globalForPrisma = global as unknown as { prisma?: PrismaClient };

function createClient() {
  // Share one small pool per instance, including concurrent Fluid requests.
  const pool = new WarshPool({
    connectionString: process.env.DATABASE_URL ?? "",
    max: readIntEnv("DATABASE_POOL_MAX", 3, { min: 1, max: 20, scope: "[prisma]" }),
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    // Connection timeout stops at checkout. Bound reads on half-open sockets too.
    query_timeout: 30_000,
    keepAlive: true,
  });
  if (process.env.VERCEL === "1") attachDatabasePool(pool);
  const adapter = new PrismaPg(pool, { disposeExternalPool: true });
  return new PrismaClient({ adapter } as ConstructorParameters<typeof PrismaClient>[0]);
}

export const prisma = globalForPrisma.prisma ?? createClient();
globalForPrisma.prisma = prisma;
