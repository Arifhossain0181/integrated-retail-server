import type { NextFunction, Request, Response } from "express";

import { prisma } from "../database/prisma.js";
import { forbidden } from "../errors/api-error.js";
import { getMembership, type MembershipContext, type Principal } from "./principal.types.js";

function unauthorizedResponse(res: Response): void {
  res.status(401).json({ success: false, message: "Authentication required" });
}

function forbiddenResponse(res: Response, message: string): void {
  res.status(403).json({ success: false, message });
}

export async function loadPrincipal(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = req.authSession?.user;
  if (!user) {
    unauthorizedResponse(res);
    return;
  }

  try {
    const memberships = await prisma.organizationMember.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      select: {
        id: true,
        organizationId: true,
        status: true,
        organization: { select: { status: true } },
        roles: { select: { role: { select: { code: true } } } },
        branches: { select: { branchId: true } },
      },
    });

    if (memberships.length === 0) {
      forbiddenResponse(res, "Membership required");
      return;
    }

    const principal: Principal = {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        organizationId: user.organizationId,
        branchId: user.branchId,
      },
      memberships: memberships.map((membership) => ({
        membershipId: membership.id,
        organizationId: membership.organizationId,
        roleCodes: membership.roles.map((entry) => entry.role.code),
        branchIds: membership.branches.map((entry) => entry.branchId),
        status: membership.status,
        organizationStatus: membership.organization.status,
      })),
    };

    req.principal = principal;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireMembership(param = "organizationId") {
  return (req: Request, res: Response, next: NextFunction): void => {
    const principal = req.principal;
    const organizationId = req.params[param];

    if (!principal || typeof organizationId !== "string") {
      unauthorizedResponse(res);
      return;
    }

    const membership = getMembership(principal, organizationId);
    if (!membership) {
      res.status(404).json({ success: false, message: "Organization not found" });
      return;
    }

    req.membership = membership;
    next();
  };
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const membership: MembershipContext | undefined = req.membership;
    if (!membership) {
      forbiddenResponse(res, "Membership required");
      return;
    }

    if (membership.roleCodes.includes("SUPER_ADMIN")) {
      next();
      return;
    }

    if (allowedRoles.some((role) => membership.roleCodes.includes(role))) {
      next();
      return;
    }

    forbiddenResponse(res, "Insufficient permissions");
  };
}

export function requireAdminOrBranchManager(param = "branchId") {
  return (req: Request, res: Response, next: NextFunction): void => {
    const membership = req.membership;
    if (!membership) {
      forbiddenResponse(res, "Membership required");
      return;
    }

    if (membership.roleCodes.includes("ADMIN") || membership.roleCodes.includes("SUPER_ADMIN")) {
      next();
      return;
    }

    if (
      membership.roleCodes.includes("BRANCH_MANAGER") &&
      typeof req.params[param] === "string" &&
      membership.branchIds.includes(req.params[param])
    ) {
      next();
      return;
    }

    forbiddenResponse(res, "Insufficient permissions");
  };
}

export function requireBranchAccess(param = "branchId") {
  return (req: Request, res: Response, next: NextFunction): void => {
    const membership = req.membership;
    if (!membership) {
      forbiddenResponse(res, "Membership required");
      return;
    }

    if (membership.roleCodes.includes("ADMIN") || membership.roleCodes.includes("SUPER_ADMIN")) {
      next();
      return;
    }

    if (typeof req.params[param] === "string" && membership.branchIds.includes(req.params[param])) {
      next();
      return;
    }

    forbiddenResponse(res, "Branch access required");
  };
}

export function requireActiveOrg(req: Request, res: Response, next: NextFunction): void {
  const membership = req.membership;
  if (!membership) {
    forbiddenResponse(res, "Membership required");
    return;
  }

  if (membership.organizationStatus !== "ACTIVE") {
    res.status(422).json({ success: false, message: "Organization is not active" });
    return;
  }

  next();
}