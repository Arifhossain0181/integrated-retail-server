import type { MembershipStatus, OrganizationStatus } from "../../generated/prisma/enums.js";
import type { PaginatedData } from "../../common/response/response.js";

export interface BranchSummary {
  id: string;
  code: string;
  name: string;
  status: string;
  isDefault: boolean;
}

export interface OrganizationResponse {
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
  status: OrganizationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationWithMembership extends OrganizationResponse {
  roles: string[];
  branches: BranchSummary[];
}

export interface OrganizationListData extends PaginatedData<OrganizationWithMembership> {}

export interface MembershipUserResponse {
  id: string;
  name: string;
  email: string;
}

export interface MembershipResponse {
  id: string;
  status: MembershipStatus;
  joinedAt: string;
  user: MembershipUserResponse;
  roles: string[];
  branches: BranchSummary[];
}