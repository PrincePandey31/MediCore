import { PrismaClient } from "@prisma/client";
import { Redis } from "ioredis";
import type { AppConfig } from "./env.js";

export function createDependencies(config: AppConfig) {
  if (!config.DATABASE_URL || !config.REDIS_URL) {
    throw new Error("DATABASE_URL and REDIS_URL are required to start the API");
  }
  const prisma = new PrismaClient({ datasourceUrl: config.DATABASE_URL });
  const redis = new Redis(config.REDIS_URL, {
    lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 1,
    connectTimeout: 1500, commandTimeout: 1500,
    retryStrategy: (attempt: number) => Math.min(attempt * 250, 2000),
  });
  redis.on("error", () => { /* Readiness reports dependency failures without leaking connection details. */ });
  void redis.connect().catch(() => {});
  async function ready() {
    const results = await Promise.allSettled([
      prisma.$queryRaw`SELECT 1`, redis.ping(),
    ]);
    return results.every(result => result.status === "fulfilled");
  }
  async function close() {
    redis.disconnect();
    await prisma.$disconnect();
  }
  return { prisma, redis, ready, close };
}
