import type { Prisma } from "../../generated/prisma/client.js";
import type { Request } from "express";

export interface AuditContext {
  actorId: string;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuditInput extends AuditContext {
  organizationId: string;
  action: string;
  entityType: "ORGANIZATION" | "BRANCH";
  entityId: string;
  oldValues?: Prisma.InputJsonValue;
  newValues?: Prisma.InputJsonValue;
}

export function requestAuditContext(req: Request, actorId: string): AuditContext {
  return {
    actorId,
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
  };
}

export async function recordAudit(
  client: Prisma.TransactionClient,
  input: AuditInput
): Promise<void> {
  await client.auditLog.create({
    data: {
      organizationId: input.organizationId,
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ...(input.oldValues === undefined ? {} : { oldValues: input.oldValues }),
      ...(input.newValues === undefined ? {} : { newValues: input.newValues }),
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    },
  });
}