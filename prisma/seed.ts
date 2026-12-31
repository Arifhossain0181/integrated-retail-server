import "dotenv/config";

import * as argon2 from "argon2";

import { prisma } from "../src/common/database/prisma.js";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required to run the seed");
}

const permissions = [
  { code: "organization.read", description: "View organization details" },
  { code: "organization.update", description: "Update organization settings" },
  { code: "organization.archive", description: "Archive an organization" },
  { code: "member.read", description: "View organization members" },
  { code: "member.invite", description: "Invite organization members" },
  { code: "member.update", description: "Update member status and roles" },
  { code: "member.remove", description: "Remove organization members" },
  { code: "role.read", description: "View roles and permissions" },
  { code: "role.create", description: "Create organization roles" },
  { code: "role.update", description: "Update organization roles" },
  { code: "role.delete", description: "Delete organization roles" },
  { code: "branch.read", description: "View branches" },
  { code: "branch.create", description: "Create branches" },
  { code: "branch.update", description: "Update branches" },
  { code: "branch.deactivate", description: "Deactivate branches" },
  { code: "product.read", description: "View products" },
  { code: "product.create", description: "Create products" },
  { code: "product.update", description: "Update products" },
  { code: "product.delete", description: "Delete products" },
  { code: "product.publish", description: "Publish or archive products" },
  { code: "product.import", description: "Import products" },
  { code: "category.read", description: "View categories" },
  { code: "category.create", description: "Create categories" },
  { code: "category.update", description: "Update categories" },
  { code: "category.delete", description: "Delete categories" },
  { code: "brand.read", description: "View brands" },
  { code: "brand.create", description: "Create brands" },
  { code: "brand.update", description: "Update brands" },
  { code: "brand.delete", description: "Delete brands" },
  { code: "inventory.read", description: "View inventory" },
  { code: "inventory.adjust", description: "Adjust stock levels" },
  { code: "inventory.transfer", description: "Transfer stock between warehouses" },
  { code: "inventory.count", description: "Perform stock counts" },
  { code: "inventory.reserve", description: "Reserve and release stock" },
  { code: "warehouse.read", description: "View warehouses" },
  { code: "warehouse.create", description: "Create warehouses" },
  { code: "warehouse.update", description: "Update warehouses" },
  { code: "warehouse.deactivate", description: "Deactivate warehouses" },
  { code: "customer.read", description: "View customers" },
  { code: "customer.create", description: "Create customers" },
  { code: "customer.update", description: "Update customers" },
  { code: "customer.delete", description: "Delete customers" },
  { code: "order.read", description: "View orders" },
  { code: "order.create", description: "Create orders" },
  { code: "order.update", description: "Update orders" },
  { code: "order.cancel", description: "Cancel orders" },
  { code: "order.refund", description: "Refund orders" },
  { code: "payment.read", description: "View payments" },
  { code: "payment.create", description: "Create payments" },
  { code: "payment.capture", description: "Capture payments" },
  { code: "payment.refund", description: "Refund payments" },
  { code: "return.refund", description: "Refund returns" },
  { code: "return.read", description: "View returns" },
  { code: "return.create", description: "Create returns" },
  { code: "return.approve", description: "Approve returns" },
  { code: "return.receive", description: "Receive returned items" },
  { code: "purchase.read", description: "View purchase orders" },
  { code: "purchase.create", description: "Create purchase orders" },
  { code: "purchase.update", description: "Update purchase orders" },
  { code: "purchase.approve", description: "Approve purchase orders" },
  { code: "purchase.receive", description: "Receive purchase orders" },
  { code: "vendor.read", description: "View vendors" },
  { code: "vendor.create", description: "Create vendors" },
  { code: "vendor.update", description: "Update vendors" },
  { code: "vendor.deactivate", description: "Deactivate vendors" },
  { code: "shipment.read", description: "View shipments" },
  { code: "shipment.create", description: "Create shipments" },
  { code: "shipment.assign", description: "Assign couriers" },
  { code: "shipment.update", description: "Update shipment status" },
  { code: "shipment.deliver", description: "Mark shipments delivered" },
  { code: "cash.read", description: "View cash sessions" },
  { code: "cash.open", description: "Open cash sessions" },
  { code: "cash.close", description: "Close cash sessions" },
  { code: "cash.reconcile", description: "Reconcile cash sessions" },
  { code: "report.read", description: "View reports" },
  { code: "report.inventory", description: "View inventory reports" },
  { code: "report.sales", description: "View sales reports" },
  { code: "report.purchase", description: "View purchase reports" },
  { code: "report.tax", description: "View tax reports" },
  { code: "audit.read", description: "View audit logs" },
  { code: "settings.read", description: "View system settings" },
  { code: "settings.update", description: "Update system settings" },
] as const;

const roles = [
  {
    code: "ADMIN",
    name: "Administrator",
    description: "Full organization administration within the tenant",
    isSystem: true,
    permissions: permissions.map((permission) => permission.code),
  },
  {
    code: "SUPER_ADMIN",
    name: "Super Administrator",
    description: "Platform-level administrator; not assigned by the development seed",
    isSystem: true,
    permissions: permissions.map((permission) => permission.code),
  },
  {
    code: "BRANCH_MANAGER",
    name: "Branch Manager",
    description: "Manages branch operations and authorized inventory",
    isSystem: true,
    permissions: [
      "branch.read",
      "branch.update",
      "product.read",
      "product.update",
      "inventory.read",
      "inventory.adjust",
      "inventory.transfer",
      "inventory.count",
      "order.read",
      "order.update",
      "payment.read",
      "return.read",
      "return.approve",
      "shipment.read",
      "shipment.update",
      "cash.read",
      "cash.close",
      "cash.reconcile",
      "report.read",
      "report.inventory",
      "report.sales",
    ],
  },
  {
    code: "CASHIER",
    name: "Cashier",
    description: "Processes POS sales and cash sessions",
    isSystem: true,
    permissions: [
      "product.read",
      "customer.read",
      "customer.create",
      "order.read",
      "order.create",
      "payment.read",
      "payment.create",
      "return.read",
      "return.create",
      "shipment.read",
      "cash.read",
      "cash.open",
      "cash.close",
    ],
  },
  {
    code: "SALES_MANAGER",
    name: "Sales Manager",
    description: "Manages sales, customers, and returns",
    isSystem: true,
    permissions: [
      "product.read",
      "product.update",
      "customer.read",
      "customer.create",
      "customer.update",
      "order.read",
      "order.update",
      "payment.read",
      "return.read",
      "return.create",
      "return.approve",
      "shipment.read",
      "report.read",
      "report.sales",
    ],
  },
  {
    code: "ACCOUNTANT",
    name: "Accountant",
    description: "Views financial records and reports",
    isSystem: true,
    permissions: [
      "order.read",
      "payment.read",
      "payment.refund",
      "return.read",
      "return.refund",
      "report.read",
      "report.sales",
      "report.purchase",
      "report.tax",
      "audit.read",
    ],
  },
  {
    code: "PURCHASE_MANAGER",
    name: "Purchase Manager",
    description: "Manages procurement and vendors",
    isSystem: true,
    permissions: [
      "purchase.read",
      "purchase.create",
      "purchase.update",
      "purchase.approve",
      "purchase.receive",
      "vendor.read",
      "vendor.create",
      "vendor.update",
      "inventory.read",
      "report.read",
      "report.purchase",
    ],
  },
  {
    code: "WAREHOUSE_MANAGER",
    name: "Warehouse Manager",
    description: "Manages warehouses and stock operations",
    isSystem: true,
    permissions: [
      "warehouse.read",
      "warehouse.create",
      "warehouse.update",
      "inventory.read",
      "inventory.adjust",
      "inventory.transfer",
      "inventory.count",
      "inventory.reserve",
      "product.read",
      "report.read",
      "report.inventory",
    ],
  },
] as const;

const systemSettings = [
  { key: "app.name", value: "Integrated Retail", description: "Application display name" },
  { key: "app.defaultCurrency", value: "BDT", description: "Default organizational currency" },
  { key: "app.defaultTimezone", value: "Asia/Dhaka", description: "Default application timezone" },
  { key: "app.defaultCountry", value: "BD", description: "Default country code" },
] as const;

async function ensureRole(
  organizationId: string,
  definition: (typeof roles)[number],
  permissionIds: Map<string, string>,
): Promise<string> {
  const role = await prisma.role.upsert({
    where: {
      organizationId_code: {
        organizationId,
        code: definition.code,
      },
    },
    update: {},
    create: {
      organizationId,
      name: definition.name,
      code: definition.code,
      description: definition.description,
      isSystem: definition.isSystem,
    },
  });

  for (const code of definition.permissions) {
    const permissionId = permissionIds.get(code);
    if (!permissionId) {
      throw new Error(`Missing permission definition: ${code}`);
    }

    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: role.id,
          permissionId,
        },
      },
      update: {},
      create: {
        roleId: role.id,
        permissionId,
      },
    });
  }

  return role.id;
}

async function main(): Promise<void> {
  for (const permission of permissions) {
    await prisma.permission.upsert({
      where: { code: permission.code },
      update: { description: permission.description },
      create: {
        code: permission.code,
        description: permission.description,
      },
    });
  }

  for (const setting of systemSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {},
      create: {
        key: setting.key,
        value: setting.value,
        description: setting.description,
      },
    });
  }

  const organization = await prisma.organization.upsert({
    where: { slug: "integrated-retail-dev" },
    update: {},
    create: {
      name: "Integrated Retail (Development)",
      slug: "integrated-retail-dev",
      legalName: "Integrated Retail Development",
      businessType: "RETAIL",
      phone: "+880000000000",
      email: "dev@integrated-retail.local",
      country: "BD",
      defaultCurrency: "BDT",
      timezone: "Asia/Dhaka",
      status: "ACTIVE",
    },
  });

  const branch = await prisma.branch.upsert({
    where: {
      organizationId_code: {
        organizationId: organization.id,
        code: "MAIN",
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      name: "Main Branch",
      code: "MAIN",
      status: "ACTIVE",
    },
  });

  const defaultBranch = await prisma.branch.findFirst({
    where: { organizationId: organization.id, isDefault: true },
    select: { id: true },
  });

  if (!defaultBranch) {
    await prisma.branch.update({
      where: { id: branch.id },
      data: { isDefault: true },
    });
  }

  const permissionIds = new Map<string, string>();
  for (const permission of permissions) {
    const existing = await prisma.permission.findUnique({
      where: { code: permission.code },
      select: { id: true },
    });
    if (!existing) {
      throw new Error(`Permission was not seeded: ${permission.code}`);
    }
    permissionIds.set(permission.code, existing.id);
  }

  const roleIds = new Map<string, string>();
  for (const definition of roles) {
    roleIds.set(definition.code, await ensureRole(organization.id, definition, permissionIds));
  }

  const testEmail = process.env.SEED_TEST_USER?.trim().toLowerCase();
  const testPassword = process.env.SEED_TEST_PASSWORD;

  if (!testEmail || !testPassword) {
    console.log("Seed complete. Set SEED_TEST_USER and SEED_TEST_PASSWORD to create a development test user.");
    return;
  }

  if (testPassword.length < 12) {
    throw new Error("SEED_TEST_PASSWORD must be at least 12 characters long");
  }

  let user = await prisma.user.findUnique({
    where: { email: testEmail },
    select: { id: true },
  });

  if (!user) {
    const passwordHash = await argon2.hash(testPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 3,
      parallelism: 1,
    });

    user = await prisma.user.create({
      data: {
        name: "Development User",
        email: testEmail,
        passwordHash,
        status: "ACTIVE",
      },
      select: { id: true },
    });
  }

  const member = await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: user.id,
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      userId: user.id,
      status: "ACTIVE",
    },
  });

  const adminRoleId = roleIds.get("ADMIN");
  if (!adminRoleId) {
    throw new Error("ADMIN role was not seeded");
  }

  await prisma.organizationMemberRole.upsert({
    where: {
      memberId_roleId: {
        memberId: member.id,
        roleId: adminRoleId,
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      memberId: member.id,
      roleId: adminRoleId,
    },
  });

  await prisma.organizationMemberBranch.upsert({
    where: {
      memberId_branchId: {
        memberId: member.id,
        branchId: branch.id,
      },
    },
    update: {},
    create: {
      organizationId: organization.id,
      memberId: member.id,
      branchId: branch.id,
    },
  });

  console.log(`Seed complete for organization "${organization.slug}" and user "${testEmail}".`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });