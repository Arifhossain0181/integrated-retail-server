import "dotenv/config";

import { Redis } from "ioredis";
import { Worker } from "bullmq";

const connection = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

connection.on("error", (error) => {
  console.error("[bullmq:connection] error:", error.message);
});

const worker = new Worker(
  process.env.WORKER_QUEUE ?? "notifications",
  async (job) => {
    console.log("Processing job:", job.name);
    console.log("Job data:", job.data);
    // Actual notification logic will go here.
  },
  {
    connection,
    concurrency: 5,
  }
);

worker.on("completed", (job) => {
  console.log("Completed:", job.id);
});

worker.on("failed", (job, error) => {
  console.error("Failed:", job?.id, error.message);
});

worker.on("error", (error) => {
  console.error("[worker] error:", error.message);
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down worker`);

  await worker.close();
  await connection.quit();
  console.log("Worker shutdown complete");
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});