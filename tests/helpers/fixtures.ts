import { randomUUID } from "node:crypto";
import { prisma } from "../../src/common/database/prisma.js";
import type {
  Branch,
  Organization,
  OrganizationMember,
  Role,
  User,
} from "../../src/generated/prisma/client.js";

export function authHeaders(email: string) {
  return { "x-test-user-email": email };
}

export async function createUser(opts?: {
  email?: string;
  name?: string;
  status?: "ACTIVE" | "SUSPENDED" | "INACTIVE";
}): Promise<User> {
  return prisma.user.create({
    data: {
      name: opts?.name ?? `User ${randomUUID().slice(0, 6)}`,
      email: opts?.email ?? `user-${randomUUID()}@example.test`,
      passwordHash: "dev-only-password-hash",
      status: opts?.status ?? "ACTIVE",
    },
  });
}

export async function createRole(organizationId: string, code = "ADMIN", name = "Administrator"): Promise<Role> {
  return prisma.role.create({
    data: { organizationId, name, code, isSystem: true },
  });
}

export async function assignRole(
  organizationId: string,
  memberId: string,
  roleId: string
): Promise<void> {
  await prisma.organizationMemberRole.create({
    data: { organizationId, memberId, roleId },
  });
}

export async function assignBranch(
  organizationId: string,
  memberId: string,
  branchId: string
): Promise<void> {
  await prisma.organizationMemberBranch.create({
    data: { organizationId, memberId, branchId },
  });
}

export interface OrganizationFixture {
  organization: Organization;
  branch: Branch;
  role: Role;
  member: OrganizationMember;
}

export async function createOrganizationWithAdmin(
  user: User,
  opts?: { name?: string; slug?: string }
): Promise<OrganizationFixture> {
  const slug = opts?.slug ?? `org-${randomUUID()}`;
  const organization = await prisma.organization.create({
    data: {
      name: opts?.name ?? `Organization ${slug}`,
      slug,
      legalName: `${slug} Legal`,
      businessType: "RETAIL",
      phone: "+880000000000",
      email: `${slug}-${randomUUID()}@example.test`,
      country: "BD",
      defaultCurrency: "BDT",
      timezone: "Asia/Dhaka",
      status: "ACTIVE",
    },
  });

  const role = await createRole(organization.id, "ADMIN");
  const member = await prisma.organizationMember.create({
    data: { organizationId: organization.id, userId: user.id, status: "ACTIVE" },
  });
  await assignRole(organization.id, member.id, role.id);

  const branch = await prisma.branch.create({
    data: {
      organizationId: organization.id,
      name: "Main Branch",
      code: "MAIN",
      status: "ACTIVE",
      isDefault: true,
    },
  });
  await assignBranch(organization.id, member.id, branch.id);

  return { organization, branch, role, member };
}