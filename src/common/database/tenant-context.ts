export interface TenantContext {
  organizationId: string;
  userId: string;
  branchIds: string[];
}

export function hasBranchAccess(context: TenantContext, branchId: string): boolean {
  return context.branchIds.includes(branchId);
}