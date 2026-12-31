import type { NextFunction, Request, Response } from "express";

import { prisma } from "../database/prisma.js";
import type { Role } from "./auth.types.js";

const ROLE_PRIORITY: Role[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "BRANCH_MANAGER",
  "SALES_MANAGER",
  "ACCOUNTANT",
  "PURCHASE_MANAGER",
  "WAREHOUSE_MANAGER",
  "CASHIER",
  "CUSTOMER",
];

export function testAuthentication(req: Request, res: Response, next: NextFunction): void {
  if (process.env.NODE_ENV !== "test" || process.env.AUTH_TEST_ENABLED !== "true") {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  const email = req.get("x-test-user-email")?.trim().toLowerCase();
  if (!email) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return;
  }

  prisma.user
    .findUnique({
      where: { email },
      select: { id: true, name: true, email: true, status: true },
    })
    .then(async (user) => {
      if (!user || user.status !== "ACTIVE") {
        res.status(401).json({ success: false, message: "Authentication required" });
        return;
      }

      const memberships = await prisma.organizationMember.findMany({
        where: { userId: user.id, status: "ACTIVE" },
        select: {
          organizationId: true,
          roles: { select: { role: { select: { code: true } } } },
        },
      });

      const roleCodes = new Set(memberships.flatMap((membership) => membership.roles.map((entry) => entry.role.code)));
      const role = ROLE_PRIORITY.find((candidate) => roleCodes.has(candidate)) ?? "CUSTOMER";
      const organizationId = memberships[0]?.organizationId ?? null;

      req.authSession = {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role,
          organizationId,
          branchId: null,
        },
        csrfToken: "test-csrf-token",
        fingerprint: "test-fingerprint",
        expiresAt: Date.now() + 60_000,
      };

      next();
    })
    .catch(next);
}