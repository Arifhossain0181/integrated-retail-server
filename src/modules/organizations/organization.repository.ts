import { randomUUID } from "node:crypto";

import { Prisma, type Organization } from "../../generated/prisma/client.js";
import { prisma } from "../../common/database/prisma.js";
import { recordAudit, type AuditContext } from "../../common/audit/audit.js";
import { conflict, notFound, unprocessable } from "../../common/errors/api-error.js";
import type { BranchSummary } from "./organization.types.js";
import type { CreateOrganizationInput, UpdateOrganizationInput } from "./organization.validation.js";

export interface MemberOrganizationRecord {
  organization: Organization;
  roles: string[];
  branches: BranchSummary[];
}

export interface CreateOrganizationCommand extends CreateOrganizationInput, AuditContext {}

interface ListOrganizationsOptions {
  status?: Organization["status"] | undefined;
  search?: string | undefined;
  orderBy: Prisma.OrganizationOrderByWithRelationInput;
  skip: number;
  take: number;
}

function organizationSnapshot(organization: Organization) {
  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    legalName: organization.legalName,
    businessType: organization.businessType,
    phone: organization.phone,
    email: organization.email,
    country: organization.country,
    defaultCurrency: organization.defaultCurrency,
    timezone: organization.timezone,
    status: organization.status,
  };
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200)
    .replace(/-+$/g, "");
}

export async function createOrganizationWithOwner(
  input: CreateOrganizationCommand
): Promise<Organization> {
  const { actorId, ipAddress, userAgent, ...organizationData } = input;

  try {
    return await prisma.$transaction(async (tx) => {
      const requestedSlug = organizationData.slug;
      let slug: string;

      if (requestedSlug) {
        const existing = await tx.organization.findUnique({
          where: { slug: requestedSlug },
          select: { id: true },
        });
        if (existing) {
          throw conflict("Organization slug already exists");
        }
        slug = requestedSlug;
      } else {
        const baseSlug = slugify(organizationData.name) || `organization-${randomUUID().slice(0, 8)}`;
        slug = baseSlug;
        let suffix = 2;

        while (await tx.organization.findUnique({ where: { slug }, select: { id: true } })) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
          if (suffix > 100) {
            throw conflict("Could not generate a unique organization slug");
          }
        }
      }

      const organization = await tx.organization.create({
        data: {
          name: organizationData.name,
          slug,
          legalName: organizationData.legalName ?? null,
          businessType: organizationData.businessType,
          phone: organizationData.phone ?? null,
          email: organizationData.email ?? null,
          country: organizationData.country,
          defaultCurrency: organizationData.defaultCurrency,
          timezone: organizationData.timezone,
        },
      });

      const role = await tx.role.create({
        data: {
          organizationId: organization.id,
          name: "Administrator",
          code: "ADMIN",
          description: "Organization administrator",
          isSystem: true,
        },
      });

      const member = await tx.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId: actorId,
          status: "ACTIVE",
        },
      });

      await tx.organizationMemberRole.create({
        data: {
          organizationId: organization.id,
          memberId: member.id,
          roleId: role.id,
        },
      });

      await recordAudit(tx, {
        actorId,
        ipAddress,
        userAgent,
        organizationId: organization.id,
        action: "organization.create",
        entityType: "ORGANIZATION",
        entityId: organization.id,
        newValues: organizationSnapshot(organization),
      });

      return organization;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw conflict("Organization slug already exists");
    }
    throw error;
  }
}

export async function listOrganizationsForUser(
  userId: string,
  options: ListOrganizationsOptions
): Promise<{ items: MemberOrganizationRecord[]; total: number }> {
  const memberships = await prisma.organizationMember.findMany({
    where: { userId, status: "ACTIVE" },
    select: { organizationId: true },
  });

  const organizationIds = memberships.map((membership) => membership.organizationId);
  if (organizationIds.length === 0) {
    return { items: [], total: 0 };
  }

  const where: Prisma.OrganizationWhereInput = { id: { in: organizationIds } };
  if (options.status) {
    where.status = options.status;
  }
  if (options.search) {
    where.OR = [
      { name: { contains: options.search, mode: "insensitive" } },
      { slug: { contains: options.search, mode: "insensitive" } },
      { email: { contains: options.search, mode: "insensitive" } },
    ];
  }

  return prisma.$transaction(async (tx) => {
    const [organizations, total] = await Promise.all([
      tx.organization.findMany({
        where,
        orderBy: options.orderBy,
        skip: options.skip,
        take: options.take,
        include: {
          branches: {
            select: { id: true, code: true, name: true, status: true, isDefault: true },
            orderBy: { code: "asc" },
          },
        },
      }),
      tx.organization.count({ where }),
    ]);

    if (organizations.length === 0) {
      return { items: [], total };
    }

    const memberRows = await tx.organizationMember.findMany({
      where: {
        userId,
        organizationId: { in: organizations.map((organization) => organization.id) },
      },
      select: {
        organizationId: true,
        roles: { select: { role: { select: { code: true } } } },
        branches: {
          select: {
            branchId: true,
            branch: { select: { id: true, code: true, name: true, status: true, isDefault: true } },
          },
        },
      },
    });

    const rolesByOrganization = new Map<string, string[]>();
    const branchesByOrganization = new Map<string, BranchSummary[]>();

    for (const row of memberRows) {
      rolesByOrganization.set(
        row.organizationId,
        row.roles.map((entry) => entry.role.code)
      );
      branchesByOrganization.set(
        row.organizationId,
        row.branches.map((entry) => ({
          id: entry.branch.id,
          code: entry.branch.code,
          name: entry.branch.name,
          status: entry.branch.status,
          isDefault: entry.branch.isDefault,
        }))
      );
    }

    return {
      items: organizations.map((organization) => ({
        organization,
        roles: rolesByOrganization.get(organization.id) ?? [],
        branches: branchesByOrganization.get(organization.id) ?? [],
      })),
      total,
    };
  });
}

export async function findOrganizationById(id: string): Promise<Organization | null> {
  return prisma.organization.findUnique({ where: { id } });
}

export async function findOrganizationWithMembership(
  organizationId: string,
  userId: string
): Promise<MemberOrganizationRecord | null> {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      branches: {
        select: { id: true, code: true, name: true, status: true, isDefault: true },
        orderBy: { code: "asc" },
      },
    },
  });
  if (!organization) {
    return null;
  }

  const membership = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: {
      roles: { select: { role: { select: { code: true } } } },
      branches: {
        select: {
          branch: { select: { id: true, code: true, name: true, status: true, isDefault: true } },
        },
      },
    },
  });
  if (!membership) {
    return null;
  }

  return {
    organization,
    roles: membership.roles.map((entry) => entry.role.code),
    branches: membership.branches.map((entry) => ({
      id: entry.branch.id,
      code: entry.branch.code,
      name: entry.branch.name,
      status: entry.branch.status,
      isDefault: entry.branch.isDefault,
    })),
  };
}

export async function listOrganizationMembers(organizationId: string) {
  return prisma.organizationMember.findMany({
    where: { organizationId },
    select: {
      id: true,
      status: true,
      joinedAt: true,
      user: { select: { id: true, name: true, email: true } },
      roles: { select: { role: { select: { code: true } } } },
      branches: {
        select: { branch: { select: { id: true, code: true, name: true, status: true, isDefault: true } } },
      },
    },
    orderBy: { joinedAt: "asc" },
  });
}

export async function updateOrganization(
  id: string,
  data: UpdateOrganizationInput,
  audit: AuditContext
): Promise<Organization> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.organization.findUnique({ where: { id } });
    if (!existing) {
      throw notFound("Organization not found");
    }
    if (existing.status !== "ACTIVE") {
      throw unprocessable("Archived or inactive organizations cannot be modified");
    }

    const updateData: Prisma.OrganizationUpdateInput = {};

    if (data.name !== undefined) {
      updateData.name = data.name;
    }
    if (data.legalName !== undefined) {
      updateData.legalName = data.legalName;
    }
    if (data.businessType !== undefined) {
      updateData.businessType = data.businessType;
    }
    if (data.phone !== undefined) {
      updateData.phone = data.phone;
    }
    if (data.email !== undefined) {
      updateData.email = data.email;
    }
    if (data.country !== undefined) {
      updateData.country = data.country;
    }
    if (data.defaultCurrency !== undefined) {
      updateData.defaultCurrency = data.defaultCurrency;
    }
    if (data.timezone !== undefined) {
      updateData.timezone = data.timezone;
    }

    const updated = await tx.organization.update({
      where: { id },
      data: updateData,
    });

    await recordAudit(tx, {
      ...audit,
      organizationId: id,
      action: "organization.update",
      entityType: "ORGANIZATION",
      entityId: id,
      oldValues: organizationSnapshot(existing),
      newValues: organizationSnapshot(updated),
    });

    return updated;
  });
}

export async function archiveOrganization(
  id: string,
  audit: AuditContext
): Promise<Organization> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.organization.findUnique({ where: { id } });
    if (!existing) {
      throw notFound("Organization not found");
    }
    if (existing.status === "ARCHIVED") {
      throw conflict("Organization is already archived");
    }
    if (existing.status !== "ACTIVE") {
      throw conflict("Only active organizations can be archived");
    }

    const updated = await tx.organization.update({
      where: { id },
      data: { status: "ARCHIVED" },
    });

    await recordAudit(tx, {
      ...audit,
      organizationId: id,
      action: "organization.archive",
      entityType: "ORGANIZATION",
      entityId: id,
      oldValues: organizationSnapshot(existing),
      newValues: organizationSnapshot(updated),
    });

    return updated;
  });
}

export async function restoreOrganization(
  id: string,
  audit: AuditContext
): Promise<Organization> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.organization.findUnique({ where: { id } });
    if (!existing) {
      throw notFound("Organization not found");
    }
    if (existing.status === "ACTIVE") {
      throw conflict("Organization is already active");
    }
    if (existing.status !== "ARCHIVED") {
      throw conflict("Only archived organizations can be restored");
    }

    const updated = await tx.organization.update({
      where: { id },
      data: { status: "ACTIVE" },
    });

    await recordAudit(tx, {
      ...audit,
      organizationId: id,
      action: "organization.restore",
      entityType: "ORGANIZATION",
      entityId: id,
      oldValues: organizationSnapshot(existing),
      newValues: organizationSnapshot(updated),
    });

    return updated;
  });
}