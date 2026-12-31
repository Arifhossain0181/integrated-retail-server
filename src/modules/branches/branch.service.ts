import { buildPaginationMeta } from "../../common/pagination/pagination.js";
import { parseOrderBy } from "../../common/sort/sort.js";
import { notFound } from "../../common/errors/api-error.js";
import type { AuditContext } from "../../common/audit/audit.js";
import { BRANCH_SORT_FIELDS } from "./branch.constants.js";
import { toBranchResponse } from "./branch.mapper.js";
import * as repository from "./branch.repository.js";
import type {
  CreateBranchInput,
  ListBranchesQuery,
  UpdateBranchInput,
} from "./branch.validation.js";
import type { BranchListData, BranchResponse, BranchStatisticsResponse } from "./branch.types.js";

export async function createBranch(
  organizationId: string,
  input: CreateBranchInput,
  audit: AuditContext
): Promise<BranchResponse> {
  const branch = await repository.createBranch({
    ...input,
    organizationId,
    ...audit,
  });
  return toBranchResponse(branch);
}

export async function listBranches(
  organizationId: string,
  query: ListBranchesQuery
): Promise<BranchListData> {
  const orderBy = parseOrderBy(query.sort, BRANCH_SORT_FIELDS, "createdAt", "desc");
  const result = await repository.listBranches(organizationId, {
    status: query.status,
    search: query.search,
    orderBy,
    skip: (query.page - 1) * query.limit,
    take: query.limit,
  });

  return {
    items: result.items.map((branch) => toBranchResponse(branch)),
    pagination: buildPaginationMeta(result.total, query.page, query.limit),
  };
}

export async function getBranch(
  organizationId: string,
  branchId: string
): Promise<BranchResponse> {
  const branch = await repository.findBranchById(branchId, organizationId);
  if (!branch) {
    throw notFound("Branch not found");
  }
  return toBranchResponse(branch);
}

export async function updateBranch(
  organizationId: string,
  branchId: string,
  input: UpdateBranchInput,
  audit: AuditContext
): Promise<BranchResponse> {
  const updated = await repository.updateBranch({
    ...input,
    branchId,
    organizationId,
    ...audit,
  });
  return toBranchResponse(updated);
}

export async function archiveBranch(
  organizationId: string,
  branchId: string,
  audit: AuditContext
): Promise<BranchResponse> {
  const updated = await repository.archiveBranch(branchId, organizationId, audit);
  return toBranchResponse(updated);
}

export async function restoreBranch(
  organizationId: string,
  branchId: string,
  audit: AuditContext
): Promise<BranchResponse> {
  const updated = await repository.restoreBranch(branchId, organizationId, audit);
  return toBranchResponse(updated);
}

export async function setDefaultBranch(
  organizationId: string,
  branchId: string,
  audit: AuditContext
): Promise<BranchResponse> {
  const updated = await repository.setDefaultBranch(branchId, organizationId, audit);
  return toBranchResponse(updated);
}

export async function getBranchStatistics(
  organizationId: string,
  branchId: string
): Promise<BranchStatisticsResponse> {
  const result = await repository.getBranchStatistics(branchId, organizationId);
  return {
    branch: toBranchResponse(result.branch),
    totals: result.totals,
  };
}