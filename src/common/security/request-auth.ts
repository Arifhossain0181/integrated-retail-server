import type { NextFunction, Request, Response } from "express";

import { authenticate } from "../../modules/auth/auth.middleware.js";
import { testAuthentication } from "./test-auth.js";

export function isTestAuthenticationEnabled(): boolean {
  return process.env.NODE_ENV === "test" && process.env.AUTH_TEST_ENABLED === "true";
}

export function authenticateRequest(req: Request, res: Response, next: NextFunction): void {
  if (isTestAuthenticationEnabled()) {
    testAuthentication(req, res, next);
    return;
  }

  authenticate(req, res, next);
}