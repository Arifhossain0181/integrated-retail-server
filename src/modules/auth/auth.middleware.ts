import type { NextFunction, Request, Response } from "express";

import { getSession, fingerprint, SESSION_COOKIE } from "./auth.service.js";
import type { Role } from "../../common/security/auth.types.js";

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const session = getSession(req.cookies?.[SESSION_COOKIE], fingerprint(req));
  if (!session) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }
  req.authSession = session;
  next();
}

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const role = req.authSession?.user.role;
    if (!role) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }
    if (role !== "SUPER_ADMIN" && !allowedRoles.includes(role)) {
      res.status(403).json({ success: false, message: "Insufficient permissions" });
      return;
    }
    next();
  };
}

export function authorizeOwner(getOwnerId: (req: Request) => string | null | undefined) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = req.authSession?.user;
    if (!user) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }
    if (user.role === "SUPER_ADMIN") {
      next();
      return;
    }
    const ownerId = getOwnerId(req);
    if (!ownerId || ownerId !== user.id) {
      res.status(403).json({ success: false, message: "Resource access denied" });
      return;
    }
    next();
  };
}
