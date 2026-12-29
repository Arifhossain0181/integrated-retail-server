import type { NextFunction, Request, Response } from "express";

import { timingSafeEqual } from "node:crypto";

export function verifyCsrf(req: Request, res: Response, next: NextFunction): void {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    next();
    return;
  }

  const session = req.authSession;
  const headerToken = req.get("x-csrf-token");

  if (!session || !headerToken) {
    res.status(403).json({ success: false, message: "CSRF token required" });
    return;
  }

  const expected = Buffer.from(session.csrfToken);
  const received = Buffer.from(headerToken);
  const valid = expected.length === received.length && timingSafeEqual(expected, received);

  if (!valid) {
    res.status(403).json({ success: false, message: "Invalid CSRF token" });
    return;
  }

  next();
}
