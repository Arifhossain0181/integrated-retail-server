export const ROLES = [
  "SUPER_ADMIN",
  "BUSINESS_OWNER",
  "ADMIN",
  "BRANCH_MANAGER",
  "CASHIER",
  "SALES_MANAGER",
  "ACCOUNTANT",
  "PURCHASE_MANAGER",
  "WAREHOUSE_MANAGER",
  "CUSTOMER",
] as const;

export type Role = (typeof ROLES)[number];

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  organizationId: string | null;
  branchId: string | null;
}

export interface SessionRecord {
  user: AuthenticatedUser;
  csrfToken: string;
  fingerprint: string;
  expiresAt: number;
}
