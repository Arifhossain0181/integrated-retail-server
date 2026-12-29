import "dotenv/config";

import IORedis from "ioredis";
import { Worker } from "bullmq";

const connection = new IORedis(
  process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
  {
    maxRetriesPerRequest: null,
  }
);

const worker = new Worker(
  "notifications",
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