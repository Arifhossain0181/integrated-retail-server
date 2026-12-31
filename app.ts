import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";

import authRoutes from "./src/modules/auth/auth.routes.js";
import organizationRoutes from "./src/modules/organizations/organization.routes.js";
import branchRoutes from "./src/modules/branches/branch.routes.js";
import { errorHandler } from "./src/common/middleware/error-handler.js";
import { prisma } from "./src/common/database/prisma.js";
import { redis } from "./src/common/redis/client.js";
import { sanitizeBody } from "./src/common/security/sanitize.js";

const app = express();

const allowedOrigins = (
  process.env.CORS_ORIGINS ?? ""
).split(",").filter(Boolean);

app.disable("x-powered-by");

app.use(helmet());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed"));
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));

app.use((req, _res, next) => {
  if (req.body && typeof req.body === "object") req.body = sanitizeBody(req.body);
  next();
});

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
  })
);

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Integrated Retail Backend Running",
    healthUrl: "/api/v1/health",
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/organizations", organizationRoutes);
app.use("/api/v1/organizations", branchRoutes);

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Integrated Retail Backend Running",
  });
});

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use(errorHandler);

async function isDependencyUp(operation: () => Promise<unknown>, timeoutMs = 2000): Promise<boolean> {
  return Promise.race([
    operation().then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((resolve) => {
      setTimeout(() => resolve(false), timeoutMs).unref();
    }),
  ]);
}

app.get("/api/v1/health/ready", async (_req, res) => {
  const [database, cache] = await Promise.all([
    isDependencyUp(() => prisma.$queryRaw`SELECT 1`),
    isDependencyUp(() => redis.ping()),
  ]);

  const ready = database && cache;

  res.status(ready ? 200 : 503).json({
    success: ready,
    database: database ? "up" : "down",
    redis: cache ? "up" : "down",
  });
});

export default app;