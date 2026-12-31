import { Redis } from "ioredis";

const connectionUrl = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
const keyPrefix = process.env.REDIS_KEY_PREFIX ?? "irs";

function createRedisClient(): Redis {
  const client = new Redis(connectionUrl, {
    keyPrefix,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: true,
    retryStrategy: (times) => Math.min(times * 200, 3000),
  });

  client.on("error", (error) => {
    console.error("[redis] error:", error.message);
  });

  return client;
}

const globalForRedis = globalThis as unknown as { redis?: Redis };

export const redis = globalForRedis.redis ?? createRedisClient();

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}

export async function disconnectRedis(): Promise<void> {
  if (
    redis.status === "end" ||
    redis.status === "wait" ||
    redis.status === "connecting" ||
    redis.status === "connect"
  ) {
    redis.disconnect();
    return;
  }
  await redis.quit();
}