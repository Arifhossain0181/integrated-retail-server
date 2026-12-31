import { Prisma, type Branch } from "../../generated/prisma/client.js";
import { prisma } from "../../common/database/prisma.js";
import { recordAudit, type AuditContext } from "../../common/audit/audit.js";
import { conflict, notFound, unprocessable } from "../../common/errors/api-error.js";
import type { CreateBranchInput, UpdateBranchInput } from "./branch.validation.js";

export interface CreateBranchCommand extends CreateBranchInput, AuditContext {
  organizationId: string;
}

export interface UpdateBranchCommand extends UpdateBranchInput, AuditContext {
  organizationId: string;
  branchId: string;
}

interface ListBranchesOptions {
  status?: Branch["status"] | undefined;
  search?: string | undefined;
  orderBy: Prisma.BranchOrderByWithRelationInput;
  skip: number;
  take: number;
}

function branchSnapshot(branch: Branch) {
  return {
    id: branch.id,
    organizationId: branch.organizationId,
    name: branch.name,
    code: branch.code,
    phone: branch.phone,
    email: branch.email,
    addressLine1: branch.addressLine1,
    addressLine2: branch.addressLine2,
    city: branch.city,
    district: branch.district,
    postalCode: branch.postalCode,
    status: branch.status,
    isDefault: branch.isDefault,
  };
}

export async function createBranch(input: CreateBranchCommand): Promise<Branch> {
  const { actorId, ipAddress, userAgent, ...data } = input;

  return prisma.$transaction(async (tx) => {
    const existingDefault = await tx.branch.findFirst({
      where: { organizationId: data.organizationId, isDefault: true },
      select: { id: true },
    });

    const createData: Prisma.BranchUncheckedCreateInput = {
      organizationId: data.organizationId,
      name: data.name,
      code: data.code,
      phone: data.phone ?? null,
      email: data.email ?? null,
      addressLine1: data.addressLine1 ?? null,
      addressLine2: data.addressLine2 ?? null,
      city: data.city ?? null,
      district: data.district ?? null,
      postalCode: data.postalCode ?? null,
      status: data.status,
      isDefault: existingDefault === null,
    };

    const branch = await tx.branch.create({
      data: createData,
    });

    await recordAudit(tx, {
      actorId,
      ipAddress,
      userAgent,
      organizationId: data.organizationId,
      action: "branch.create",
      entityType: "BRANCH",
      entityId: branch.id,
      newValues: branchSnapshot(branch),
    });

    return branch;
  });
}

export async function findBranchById(
  branchId: string,
  organizationId: string
): Promise<Branch | null> {
  return prisma.branch.findFirst({ where: { id: branchId, organizationId } });
}

export async function listBranches(
  organizationId: string,
  options: ListBranchesOptions
): Promise<{ items: Branch[]; total: number }> {
  const where: Prisma.BranchWhereInput = { organizationId };
  if (options.status) {
    where.status = options.status;
  }
  if (options.search) {
    where.OR = [
      { name: { contains: options.search, mode: "insensitive" } },
      { code: { contains: options.search, mode: "insensitive" } },
      { phone: { contains: options.search, mode: "insensitive" } },
      { email: { contains: options.search, mode: "insensitive" } },
    ];
  }

  return prisma.$transaction(async (tx) => {
    const [items, total] = await Promise.all([
      tx.branch.findMany({
        where,
        orderBy: options.orderBy,
        skip: options.skip,
        take: options.take,
      }),
      tx.branch.count({ where }),
    ]);

    return { items, total };
  });
}

export async function updateBranch(
  input: UpdateBranchCommand
): Promise<Branch> {
  const { branchId, organizationId, actorId, ipAddress, userAgent, ...data } = input;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.branch.findFirst({
      where: { id: branchId, organizationId },
    });
    if (!existing) {
      throw notFound("Branch not found");
    }
    if (existing.status === "ARCHIVED") {
      throw unprocessable("Archived branches cannot be modified");
    }

    const updateData: Prisma.BranchUpdateInput = {};

    if (data.name !== undefined) {
      updateData.name = data.name;
    }
    if (data.code !== undefined) {
      updateData.code = data.code;
    }
    if (data.phone !== undefined) {
      updateData.phone = data.phone;
    }
    if (data.email !== undefined) {
      updateData.email = data.email;
    }
    if (data.addressLine1 !== undefined) {
      updateData.addressLine1 = data.addressLine1;
    }
    if (data.addressLine2 !== undefined) {
      updateData.addressLine2 = data.addressLine2;
    }
    if (data.city !== undefined) {
      updateData.city = data.city;
    }
    if (data.district !== undefined) {
      updateData.district = data.district;
    }
    if (data.postalCode !== undefined) {
      updateData.postalCode = data.postalCode;
    }
    if (data.status !== undefined && data.status !== "ACTIVE" && existing.isDefault) {
      updateData.isDefault = false;
    }
    if (data.status !== undefined) {
      updateData.status = data.status;
    }

    const updated = await tx.branch.update({
      where: { id_organizationId: { id: branchId, organizationId } },
      data: updateData,
    });

    await recordAudit(tx, {
      actorId,
      ipAddress,
      userAgent,
      organizationId,
      action: "branch.update",
      entityType: "BRANCH",
      entityId: branchId,
      oldValues: branchSnapshot(existing),
      newValues: branchSnapshot(updated),
    });

    return updated;
  });
}

export async function archiveBranch(
  branchId: string,
  organizationId: string,
  audit: AuditContext
): Promise<Branch> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.branch.findFirst({
      where: { id: branchId, organizationId },
    });
    if (!existing) {
      throw notFound("Branch not found");
    }
    if (existing.status === "ARCHIVED") {
      throw conflict("Branch is already archived");
    }

    const updated = await tx.branch.update({
      where: { id_organizationId: { id: branchId, organizationId } },
      data: {
        status: "ARCHIVED",
        ...(existing.isDefault ? { isDefault: false } : {}),
      },
    });

    await recordAudit(tx, {
      ...audit,
      organizationId,
      action: "branch.archive",
      entityType: "BRANCH",
      entityId: branchId,
      oldValues: branchSnapshot(existing),
      newValues: branchSnapshot(updated),
    });

    return updated;
  });
}

export async function restoreBranch(
  branchId: string,
  organizationId: string,
  audit: AuditContext
): Promise<Branch> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.branch.findFirst({
      where: { id: branchId, organizationId },
    });
    if (!existing) {
      throw notFound("Branch not found");
    }
    if (existing.status === "ACTIVE") {
      throw conflict("Branch is already active");
    }

    const updated = await tx.branch.update({
      where: { id_organizationId: { id: branchId, organizationId } },
      data: { status: "ACTIVE", isDefault: false },
    });

    await recordAudit(tx, {
      ...audit,
      organizationId,
      action: "branch.restore",
      entityType: "BRANCH",
      entityId: branchId,
      oldValues: branchSnapshot(existing),
      newValues: branchSnapshot(updated),
    });

    return updated;
  });
}

export async function setDefaultBranch(
  branchId: string,
  organizationId: string,
  audit: AuditContext
): Promise<Branch> {
  return prisma.$transaction(async (tx) => {
    const branch = await tx.branch.findFirst({
      where: { id: branchId, organizationId },
    });
    if (!branch) {
      throw notFound("Branch not found");
    }
    if (branch.status !== "ACTIVE") {
      throw unprocessable("Only active branches can be set as default");
    }

    const currentDefault = await tx.branch.findFirst({
      where: { organizationId, isDefault: true },
      select: { id: true },
    });

    if (currentDefault?.id === branch.id) {
      return branch;
    }

    await tx.branch.updateMany({
      where: { organizationId, isDefault: true },
      data: { isDefault: false },
    });

    const updated = await tx.branch.update({
      where: { id_organizationId: { id: branchId, organizationId } },
      data: { isDefault: true },
    });

    await recordAudit(tx, {
      ...audit,
      organizationId,
      action: "branch.default_change",
      entityType: "BRANCH",
      entityId: branchId,
      ...(currentDefault ? { oldValues: { id: currentDefault.id, isDefault: true } } : {}),
      newValues: { id: updated.id, isDefault: true },
    });

    return updated;
  });
}

export interface BranchStatistics {
  branch: Branch;
  totals: {
    orders: number;
    revenue: string;
    cancelledOrders: number;
    customers: number;
    activeWarehouses: number;
    openCashSessions: number;
  };
}

export async function getBranchStatistics(
  branchId: string,
  organizationId: string
): Promise<BranchStatistics> {
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, organizationId },
  });
  if (!branch) {
    throw notFound("Branch not found");
  }

  const [orderAggregate, cancelledOrders, customers, activeWarehouses, openCashSessions] =
    await Promise.all([
      prisma.order.aggregate({
        where: {
          organizationId,
          branchId,
          status: { not: "CANCELLED" },
        },
        _sum: { grandTotal: true },
        _count: true,
      }),
      prisma.order.count({
        where: { organizationId, branchId, status: "CANCELLED" },
      }),
      prisma.order.groupBy({
        by: ["customerId"],
        where: {
          organizationId,
          branchId,
          customerId: { not: null },
        },
        _count: true,
      }),
      prisma.warehouse.count({
        where: { organizationId, branchId, isActive: true },
      }),
      prisma.cashSession.count({
        where: { organizationId, branchId, status: "OPEN" },
      }),
    ]);

  const revenue = orderAggregate._sum.grandTotal === null
    ? "0.00"
    : orderAggregate._sum.grandTotal.toFixed(2);

  return {
    branch,
    totals: {
      orders: orderAggregate._count,
      revenue,
      cancelledOrders,
      customers: customers.filter((entry) => entry.customerId !== null).length,
      activeWarehouses,
      openCashSessions,
    },
  };
}