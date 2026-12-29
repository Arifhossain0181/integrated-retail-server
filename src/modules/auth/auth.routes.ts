import { Router } from "express";
import { z } from "zod";

import { verifyCsrf } from "../../common/security/csrf.js";
import { sanitizeBody } from "../../common/security/sanitize.js";
import {
  authenticate,
  authorize,
  authorizeOwner,
} from "./auth.middleware.js";
import {
  SESSION_COOKIE,
  authenticate as authenticateUser,
  clearFailedAttempts,
  createSession,
  destroySession,
  fingerprint,
  getFailedAttempts,
  recordFailedAttempt,
  registerUser,
  rotateSession,
} from "./auth.service.js";
import { ROLES } from "../../common/security/auth.types.js";

const router = Router();

const loginSchema = z.object({
  email: z.email().trim().toLowerCase().max(254),
  password: z.string().min(12).max(128),
});

const registerSchema = z.object({
  email: z.email().trim().toLowerCase().max(254),
  password: z
    .string()
    .min(12)
    .max(128)
    .regex(/[a-z]/, "Password needs a lowercase letter")
    .regex(/[A-Z]/, "Password needs an uppercase letter")
    .regex(/[0-9]/, "Password needs a number")
    .regex(/[^A-Za-z0-9]/, "Password needs a symbol"),
  name: z.string().trim().min(2).max(100),
  role: z.enum(ROLES),
  organizationId: z.string().uuid().optional(),
  branchId: z.string().uuid().optional(),
});

function cookieOptions(req: import("express").Request) {
  return {
    httpOnly: true,
    secure: req.secure || process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    maxAge: 30 * 60 * 1000,
    path: "/",
  };
}

router.post("/register", authenticate, authorize("SUPER_ADMIN", "BUSINESS_OWNER"), verifyCsrf, async (req, res) => {
  const parsed = registerSchema.safeParse(sanitizeBody(req.body));
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid registration data" });
    return;
  }

  try {
    const user = await registerUser(parsed.data);
    res.status(201).json({ success: true, data: { user } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Registration failed";
    res.status(409).json({ success: false, message });
  }
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(sanitizeBody(req.body));
  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid login data" });
    return;
  }

  const bruteForceKey = `${req.ip ?? "unknown"}:${parsed.data.email}`;
  const lockout = getFailedAttempts(bruteForceKey);
  if (lockout && lockout.count >= 5) {
    res.status(429).json({ success: false, message: "Too many login attempts. Try again later." });
    return;
  }

  const user = await authenticateUser(parsed.data.email, parsed.data.password);
  if (!user) {
    const attempts = recordFailedAttempt(bruteForceKey);
    res.status(401).json({
      success: false,
      message: attempts >= 5 ? "Too many login attempts. Try again later." : "Invalid email or password",
    });
    return;
  }

  clearFailedAttempts(bruteForceKey);
  const sessionFingerprint = fingerprint(req);
  const session = rotateSession(req.cookies?.[SESSION_COOKIE], user, sessionFingerprint);
  res.cookie(SESSION_COOKIE, session.id, cookieOptions(req));
  res.status(200).json({
    success: true,
    data: { user, csrfToken: session.record.csrfToken },
  });
});

router.post("/logout", authenticate, verifyCsrf, (req, res) => {
  destroySession(req.cookies?.[SESSION_COOKIE]);
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
  res.status(200).json({ success: true, message: "Logged out" });
});

router.get("/me", authenticate, (req, res) => {
  res.status(200).json({ success: true, data: { user: req.authSession?.user, csrfToken: req.authSession?.csrfToken } });
});

router.get("/admin-check", authenticate, authorize("ADMIN", "BUSINESS_OWNER", "SUPER_ADMIN"), (_req, res) => {
  res.status(200).json({ success: true, message: "Authorized" });
});

router.get("/users/:id", authenticate, authorizeOwner((req) => {
  const id = req.params.id;
  return typeof id === "string" ? id : undefined;
}), (req, res) => {
  res.status(200).json({ success: true, data: { id: req.params.id } });
});

export default router;
