import { buildPaginationMeta } from "../../common/pagination/pagination.js";
import { parseOrderBy } from "../../common/sort/sort.js";
import { notFound } from "../../common/errors/api-error.js";
import type { AuditContext } from "../../common/audit/audit.js";
import { getMembership, type Principal } from "../../common/security/principal.types.js";
import { ORGANIZATION_SORT_FIELDS } from "./organization.constants.js";
import {
  toMembershipResponse,
  toOrganizationResponse,
  toOrganizationWithMembership,
} from "./organization.mapper.js";import * as repository from "./organization.repository.js";
import type {
  ListOrganizationsQuery,
  CreateOrganizationInput,
  UpdateOrganizationInput,
} from "./organization.validation.js";
import type { OrganizationListData, OrganizationResponse } from "./organization.types.js";

export async function createOrganization(
  input: CreateOrganizationInput,
  audit: AuditContext
): Promise<OrganizationResponse> {
  const organization = await repository.createOrganizationWithOwner({ ...input, ...audit });
  return toOrganizationResponse(organization);
}

export async function listOrganizations(
  userId: string,
  query: ListOrganizationsQuery
): Promise<OrganizationListData> {
  const orderBy = parseOrderBy(
    query.sort,
    ORGANIZATION_SORT_FIELDS,
    "createdAt",
    "desc"
  );

  const result = await repository.listOrganizationsForUser(userId, {
    status: query.status,
    search: query.search,
    orderBy,
    skip: (query.page - 1) * query.limit,
    take: query.limit,
  });

  return {
    items: result.items.map((record) =>
      toOrganizationWithMembership(record.organization, record.roles, record.branches)
    ),
    pagination: buildPaginationMeta(result.total, query.page, query.limit),
  };
}

export async function getOrganization(
  organizationId: string,
  principal: Principal
): Promise<OrganizationResponse> {
  if (!getMembership(principal, organizationId)) {
    throw notFound("Organization not found");
  }

  const record = await repository.findOrganizationWithMembership(
    organizationId,
    principal.user.id
  );
  if (!record) {
    throw notFound("Organization not found");
  }

  return toOrganizationWithMembership(record.organization, record.roles, record.branches);
}

export async function updateOrganization(
  organizationId: string,
  input: UpdateOrganizationInput,
  principal: Principal,
  audit: AuditContext
): Promise<OrganizationResponse> {
  if (!getMembership(principal, organizationId)) {
    throw notFound("Organization not found");
  }

  const updated = await repository.updateOrganization(organizationId, input, audit);
  return toOrganizationResponse(updated);
}

export async function archiveOrganization(
  organizationId: string,
  principal: Principal,
  audit: AuditContext
): Promise<OrganizationResponse> {
  if (!getMembership(principal, organizationId)) {
    throw notFound("Organization not found");
  }

  const updated = await repository.archiveOrganization(organizationId, audit);
  return toOrganizationResponse(updated);
}

export async function restoreOrganization(
  organizationId: string,
  principal: Principal,
  audit: AuditContext
): Promise<OrganizationResponse> {
  if (!getMembership(principal, organizationId)) {
    throw notFound("Organization not found");
  }

  const updated = await repository.restoreOrganization(organizationId, audit);
  return toOrganizationResponse(updated);
}

export async function listMembers(organizationId: string, principal: Principal) {
  if (!getMembership(principal, organizationId)) {
    throw notFound("Organization not found");
  }

  const members = await repository.listOrganizationMembers(organizationId);
  return members.map((member) => toMembershipResponse(member));
}