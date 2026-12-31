import { execFileSync } from "node:child_process";
import { beforeAll, describe, expect, it } from "vitest";

import { prisma } from "../src/common/database/prisma.js";

const snapshot = async () => ({
  permissions: await prisma.permission.count(),
  roles: await prisma.role.count(),
  rolePermissions: await prisma.rolePermission.count(),
  users: await prisma.user.count(),
  organizations: await prisma.organization.count(),
  members: await prisma.organizationMember.count(),
  memberRoles: await prisma.organizationMemberRole.count(),
  memberBranches: await prisma.organizationMemberBranch.count(),
  systemSettings: await prisma.systemSetting.count(),
});

beforeAll(() => {
  process.env.SEED_TEST_USER = "seed-owner@example.test";
  process.env.SEED_TEST_PASSWORD = "SeedOnlyPassword123!";

  execFileSync("npm", ["run", "db:seed"], {
    stdio: "pipe",
    env: process.env,
  });
});

describe("development seed idempotency", () => {
  it("does not duplicate data when seeded twice", async () => {
    const first = await snapshot();

    execFileSync("npm", ["run", "db:seed"], {
      stdio: "pipe",
      env: process.env,
    });

    const second = await snapshot();

    expect(second).toEqual(first);
  });

  it("assigns the development user to ADMIN and the main branch", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "seed-owner@example.test" },
      include: {
        memberships: {
          include: {
            roles: { include: { role: true } },
            branches: true,
          },
        },
      },
    });

    expect(user.memberships).toHaveLength(1);
    expect(user.memberships[0]?.roles.map((entry) => entry.role.code)).toContain("ADMIN");
    expect(user.memberships[0]?.branches).toHaveLength(1);
  });

  it("does not assign the seeded user to SUPER_ADMIN", async () => {
    const superAdminRole = await prisma.role.findFirstOrThrow({
      where: { code: "SUPER_ADMIN" },
    });

    const assignments = await prisma.organizationMemberRole.count({
      where: { roleId: superAdminRole.id },
    });

    expect(assignments).toBe(0);
  });
});