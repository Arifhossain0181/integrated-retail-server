import type {
  MembershipResponse,
  OrganizationResponse,
  OrganizationWithMembership,
  BranchSummary,
} from "./organization.types.js";

interface OrganizationSnapshot {
  id: string;
  name: string;
  slug: string;
  legalName: string | null;
  businessType: string;
  phone: string | null;
  email: string | null;
  country: string;
  defaultCurrency: string;
  timezone: string;
  status: OrganizationResponse["status"];
  createdAt: Date;
  updatedAt: Date;
}

interface BranchSnapshot {
  id: string;
  code: string;
  name: string;
  status: string;
  isDefault: boolean;
}

interface MemberSnapshot {
  id: string;
  status: MembershipResponse["status"];
  joinedAt: Date;
  user: { id: string; name: string; email: string };
  roles: Array<{ role: { code: string } }>;
  branches: Array<{ branch: BranchSnapshot }>;
}

export function toOrganizationResponse(organization: OrganizationSnapshot): OrganizationResponse {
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
    createdAt: organization.createdAt.toISOString(),
    updatedAt: organization.updatedAt.toISOString(),
  };
}

export function toBranchSummary(branch: BranchSnapshot): BranchSummary {
  return {
    id: branch.id,
    code: branch.code,
    name: branch.name,
    status: branch.status,
    isDefault: branch.isDefault,
  };
}

export function toOrganizationWithMembership(
  organization: OrganizationSnapshot,
  roles: string[],
  branches: BranchSummary[]
): OrganizationWithMembership {
  return {
    ...toOrganizationResponse(organization),
    roles,
    branches,
  };
}

export function toMembershipResponse(member: MemberSnapshot): MembershipResponse {
  return {
    id: member.id,
    status: member.status,
    joinedAt: member.joinedAt.toISOString(),
    user: member.user,
    roles: member.roles.map((entry) => entry.role.code),
    branches: member.branches.map((entry) => toBranchSummary(entry.branch)),
  };
}