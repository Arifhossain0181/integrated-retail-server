import type { MembershipStatus } from "../../generated/prisma/enums.js";

export interface PrincipalMembership {
  membershipId: string;
  organizationId: string;
  roleCodes: string[];
  branchIds: string[];
  status: MembershipStatus;
  organizationStatus: string;
}

export interface Principal {
  user: {
    id: string;
    email: string;
    name: string;
    role: string;
    organizationId: string | null;
    branchId: string | null;
  };
  memberships: PrincipalMembership[];
}

export interface MembershipContext extends PrincipalMembership {}

export function getMembership(principal: Principal | undefined, organizationId: string): MembershipContext | undefined {
  return principal?.memberships.find((membership) => membership.organizationId === organizationId);
}