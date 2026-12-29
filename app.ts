import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";

import authRoutes from "./src/modules/auth/auth.routes.js";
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

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Integrated Retail Backend Running",
  });
});

export default app;