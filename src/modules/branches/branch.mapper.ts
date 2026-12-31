import type { BranchResponse } from "./branch.types.js";

interface BranchSnapshot {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  district: string | null;
  postalCode: string | null;
  status: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toBranchResponse(branch: BranchSnapshot): BranchResponse {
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
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  };
}