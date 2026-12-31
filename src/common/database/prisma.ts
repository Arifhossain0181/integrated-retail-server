import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to initialize the Prisma client");
}

const poolMax = Number(process.env.PG_POOL_MAX ?? 10);
const connectionTimeoutMillis = Number(process.env.PG_CONNECTION_TIMEOUT_MS ?? 5000);
const idleTimeoutMillis = Number(process.env.PG_IDLE_TIMEOUT_MS ?? 10000);

const adapter = new PrismaPg(
  {
    connectionString,
    max: poolMax,
    connectionTimeoutMillis,
    idleTimeoutMillis,
  },
  {
    onPoolError: (error) => {
      console.error("[database] connection pool error:", error.message);
    },
  }
);

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const logLevel =
  process.env.PRISMA_LOG_QUERIES === "true" ? (["query", "warn", "error"] as const) : (["warn", "error"] as const);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: [...logLevel],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}