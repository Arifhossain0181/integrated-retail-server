import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "../src/common/database/prisma.js";
import { resetDatabase } from "./helpers/db.js";

function organizationData(slug: string) {
  return {
    name: `Tenant ${slug}`,
    slug,
    legalName: `Tenant Legal ${slug}`,
    businessType: "RETAIL" as const,
    phone: "+880000000000",
    email: `${slug}@example.test`,
    country: "BD" as const,
    defaultCurrency: "BDT" as const,
    timezone: "Asia/Dhaka" as const,
    status: "ACTIVE" as const,
  };
}

async function createTenant(label: string) {
  const organization = await prisma.organization.create({
    data: organizationData(`tenant-${label}-${randomUUID()}`),
  });

  const branch = await prisma.branch.create({
    data: {
      organizationId: organization.id,
      name: `Main ${label}`,
      code: "MAIN",
      status: "ACTIVE",
    },
  });

  const category = await prisma.category.create({
    data: {
      organizationId: organization.id,
      name: `Category ${label}`,
      slug: `category-${label}-${randomUUID()}`,
    },
  });

  const brand = await prisma.brand.create({
    data: {
      organizationId: organization.id,
      name: `Brand ${label}`,
      slug: `brand-${label}-${randomUUID()}`,
    },
  });

  const product = await prisma.product.create({
    data: {
      organizationId: organization.id,
      categoryId: category.id,
      brandId: brand.id,
      name: `Product ${label}`,
      slug: `product-${label}-${randomUUID()}`,
      variants: {
        create: {
          sku: `SKU-${label}-${randomUUID()}`,
          costPrice: 100,
          sellingPrice: 200,
        },
      },
    },
    include: { variants: true },
  });

  const variant = product.variants[0];

  if (!variant) {
    throw new Error("Expected the product to create a variant");
  }

  const customer = await prisma.customer.create({
    data: {
      organizationId: organization.id,
      name: `Customer ${label}`,
      phone: `880000${Math.floor(Math.random() * 1000000)}`,
    },
  });

  const warehouse = await prisma.warehouse.create({
    data: {
      organizationId: organization.id,
      branchId: branch.id,
      name: `Warehouse ${label}`,
      code: `WH-${label}`,
    },
  });

  const user = await prisma.user.create({
    data: {
      name: `User ${label}`,
      email: `user-${label}-${randomUUID()}@example.test`,
      passwordHash: "dev-only-password-hash",
      status: "ACTIVE",
    },
  });

  const order = await prisma.order.create({
    data: {
      organizationId: organization.id,
      branchId: branch.id,
      customerId: customer.id,
      orderNumber: `ORD-${label}-${randomUUID()}`,
      source: "POS",
    },
  });

  return {
    organization,
    branch,
    category,
    brand,
    product,
    variant,
    customer,
    warehouse,
    user,
    order,
  };
}

async function expectForeignKeyViolation(action: () => Promise<unknown>): Promise<void> {
  await expect(action()).rejects.toMatchObject({ code: "P2003" });
}

async function expectUniqueViolation(action: () => Promise<unknown>): Promise<void> {
  await expect(action()).rejects.toMatchObject({ code: "P2002" });
}

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("multi-tenant database integrity", () => {
  it("creates an organization with Bangladesh defaults", async () => {
    const organization = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });

    expect(organization.id).toBeTruthy();
    expect(organization.defaultCurrency).toBe("BDT");
    expect(organization.timezone).toBe("Asia/Dhaka");
    expect(organization.country).toBe("BD");
    expect(organization.businessType).toBe("RETAIL");
  });

  it("creates a branch under its organization", async () => {
    const organization = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });

    const branch = await prisma.branch.create({
      data: {
        organizationId: organization.id,
        name: "Main Branch",
        code: "MAIN",
        status: "ACTIVE",
      },
    });

    expect(branch.organizationId).toBe(organization.id);
  });

  it("creates a membership with role and branch assignments", async () => {
    const organization = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });
    const branch = await prisma.branch.create({
      data: {
        organizationId: organization.id,
        name: "Main Branch",
        code: "MAIN",
        status: "ACTIVE",
      },
    });
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: `member-${randomUUID()}@example.test`,
        passwordHash: "dev-only-password-hash",
        status: "ACTIVE",
      },
    });
    const role = await prisma.role.create({
      data: {
        organizationId: organization.id,
        name: "Administrator",
        code: "ADMIN",
        isSystem: true,
      },
    });

    const member = await prisma.organizationMember.create({
      data: {
        organizationId: organization.id,
        userId: user.id,
        status: "ACTIVE",
      },
    });

    await prisma.organizationMemberRole.create({
      data: {
        organizationId: organization.id,
        memberId: member.id,
        roleId: role.id,
      },
    });

    await prisma.organizationMemberBranch.create({
      data: {
        organizationId: organization.id,
        memberId: member.id,
        branchId: branch.id,
      },
    });

    const withRelations = await prisma.organizationMember.findUniqueOrThrow({
      where: { id: member.id },
      include: {
        roles: { include: { role: true } },
        branches: { include: { branch: true } },
      },
    });

    expect(withRelations.roles).toHaveLength(1);
    expect(withRelations.roles[0]?.role.code).toBe("ADMIN");
    expect(withRelations.branches).toHaveLength(1);
    expect(withRelations.branches[0]?.branch.code).toBe("MAIN");
  });

  it("rejects duplicate membership for the same user and organization", async () => {
    const organization = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: `member-${randomUUID()}@example.test`,
        passwordHash: "dev-only-password-hash",
        status: "ACTIVE",
      },
    });

    await prisma.organizationMember.create({
      data: {
        organizationId: organization.id,
        userId: user.id,
        status: "ACTIVE",
      },
    });

    await expectUniqueViolation(() =>
      prisma.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          status: "ACTIVE",
        },
      }),
    );
  });

  it("rejects duplicate branch codes within an organization", async () => {
    const organization = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });

    await prisma.branch.create({
      data: {
        organizationId: organization.id,
        name: "Main Branch",
        code: "MAIN",
        status: "ACTIVE",
      },
    });

    await expectUniqueViolation(() =>
      prisma.branch.create({
        data: {
          organizationId: organization.id,
          name: "Duplicate Branch",
          code: "MAIN",
          status: "ACTIVE",
        },
      }),
    );
  });

  it("allows the same branch code in different organizations", async () => {
    const organizationA = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });
    const organizationB = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });

    const branchA = await prisma.branch.create({
      data: {
        organizationId: organizationA.id,
        name: "Main Branch A",
        code: "MAIN",
        status: "ACTIVE",
      },
    });
    const branchB = await prisma.branch.create({
      data: {
        organizationId: organizationB.id,
        name: "Main Branch B",
        code: "MAIN",
        status: "ACTIVE",
      },
    });

    expect(branchA.id).not.toBe(branchB.id);
  });

  it("maintains organization integrity for products and variants", async () => {
    const tenant = await createTenant("integrity");

    expect(tenant.product.organizationId).toBe(tenant.organization.id);
    expect(tenant.variant.organizationId).toBe(tenant.organization.id);
    expect(tenant.product.categoryId).toBe(tenant.category.id);
    expect(tenant.product.brandId).toBe(tenant.brand.id);
    expect(tenant.product.variants).toHaveLength(1);
  });

  it("restricts deletion of parents referenced by financial and operational records", async () => {
    const tenant = await createTenant("restrict");

    await expectForeignKeyViolation(() => prisma.customer.delete({ where: { id: tenant.customer.id } }));
    await expectForeignKeyViolation(() => prisma.branch.delete({ where: { id: tenant.branch.id } }));
    await expectForeignKeyViolation(() => prisma.organization.delete({ where: { id: tenant.organization.id } }));
  });

  it("rejects cross-organization products, orders, items, payments, inventory, memberships, and branch assignments", async () => {
    const tenantA = await createTenant("a");
    const tenantB = await createTenant("b");

    const memberA = await prisma.organizationMember.create({
      data: {
        organizationId: tenantA.organization.id,
        userId: tenantA.user.id,
        status: "ACTIVE",
      },
    });

    const roleB = await prisma.role.create({
      data: {
        organizationId: tenantB.organization.id,
        name: "Foreign Role",
        code: "FOREIGN_ROLE",
      },
    });

    await expectForeignKeyViolation(() =>
      prisma.product.create({
        data: {
          organizationId: tenantB.organization.id,
          categoryId: tenantA.category.id,
          name: "Cross Org Product",
          slug: `cross-product-${randomUUID()}`,
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.order.create({
        data: {
          organizationId: tenantA.organization.id,
          branchId: tenantB.branch.id,
          orderNumber: `CROSS-BRANCH-${randomUUID()}`,
          source: "POS",
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.order.create({
        data: {
          organizationId: tenantA.organization.id,
          customerId: tenantB.customer.id,
          orderNumber: `CROSS-CUSTOMER-${randomUUID()}`,
          source: "ECOMMERCE",
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.orderItem.create({
        data: {
          organizationId: tenantA.organization.id,
          orderId: tenantA.order.id,
          variantId: tenantB.variant.id,
          productName: "Cross Org Item",
          skuSnapshot: "CROSS-SKU",
          quantity: 1,
          unitPrice: 0,
          lineTotal: 0,
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.payment.create({
        data: {
          organizationId: tenantA.organization.id,
          orderId: tenantB.order.id,
          method: "CASH",
          amount: 0,
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.inventoryBalance.create({
        data: {
          organizationId: tenantB.organization.id,
          warehouseId: tenantB.warehouse.id,
          variantId: tenantA.variant.id,
          quantityOnHand: 0,
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.stockReservation.create({
        data: {
          organizationId: tenantA.organization.id,
          orderId: tenantA.order.id,
          warehouseId: tenantB.warehouse.id,
          variantId: tenantA.variant.id,
          quantity: 1,
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.organizationMemberRole.create({
        data: {
          organizationId: tenantA.organization.id,
          memberId: memberA.id,
          roleId: roleB.id,
        },
      }),
    );

    await expectForeignKeyViolation(() =>
      prisma.organizationMemberBranch.create({
        data: {
          organizationId: tenantA.organization.id,
          memberId: memberA.id,
          branchId: tenantB.branch.id,
        },
      }),
    );
  });

  it("maintains permission and role relationships", async () => {
    const organization = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });
    const permission = await prisma.permission.create({
      data: { code: "test.read", description: "Test permission" },
    });
    const role = await prisma.role.create({
      data: {
        organizationId: organization.id,
        name: "Test Role",
        code: "TEST_ROLE",
      },
    });

    await prisma.rolePermission.create({
      data: {
        roleId: role.id,
        permissionId: permission.id,
      },
    });

    const withPermissions = await prisma.role.findUniqueOrThrow({
      where: { id: role.id },
      include: { permissions: { include: { permission: true } } },
    });

    expect(withPermissions.permissions).toHaveLength(1);
    expect(withPermissions.permissions[0]?.permission.code).toBe("test.read");

    await expectUniqueViolation(() =>
      prisma.rolePermission.create({
        data: {
          roleId: role.id,
          permissionId: permission.id,
        },
      }),
    );

    await expectUniqueViolation(() =>
      prisma.permission.create({
        data: { code: "test.read" },
      }),
    );

    await expectUniqueViolation(() =>
      prisma.role.create({
        data: {
          organizationId: organization.id,
          name: "Test Role",
          code: "OTHER_ROLE",
        },
      }),
    );

    const otherOrganization = await prisma.organization.create({
      data: organizationData(`org-${randomUUID()}`),
    });

    const sameNameInOtherTenant = await prisma.role.create({
      data: {
        organizationId: otherOrganization.id,
        name: "Test Role",
        code: "TEST_ROLE_OTHER",
      },
    });

    expect(sameNameInOtherTenant.id).toBeTruthy();
  });

  it("connects to PostgreSQL through the Prisma client", async () => {
    const rows = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;

    expect(rows).toHaveLength(1);
    expect(rows[0]?.ok).toBe(1);
  });

  it("keeps migrations reproducible", () => {
    const runDeploy = () =>
      execFileSync("npx", ["prisma", "migrate", "deploy"], {
        stdio: "pipe",
        env: process.env,
      });

    expect(() => runDeploy()).not.toThrow();
    expect(() => runDeploy()).not.toThrow();
  });
});