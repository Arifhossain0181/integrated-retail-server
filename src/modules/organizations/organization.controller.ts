import type { Request, Response } from "express";

import { requestAuditContext } from "../../common/audit/audit.js";
import { unauthorized } from "../../common/errors/api-error.js";
import { getValidated } from "../../common/middleware/validate.js";
import { sendSuccess } from "../../common/response/response.js";
import type {
  ListOrganizationsQuery,
  CreateOrganizationInput,
  OrganizationParams,
  UpdateOrganizationInput,
} from "./organization.validation.js";
import type { MembershipResponse, OrganizationResponse } from "./organization.types.js";
import * as organizationService from "./organization.service.js";

function requireUser(req: Request) {
  const user = req.authSession?.user;
  if (!user) {
    throw unauthorized();
  }
  return user;
}

function requirePrincipal(req: Request) {
  const principal = req.principal;
  if (!principal) {
    throw unauthorized();
  }
  return principal;
}

export async function create(req: Request, res: Response): Promise<void> {
  const input = getValidated<CreateOrganizationInput>(req, "body");
  const user = requireUser(req);

  const data = await organizationService.createOrganization(
    input,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 201, "Organization created");
}

export async function list(req: Request, res: Response): Promise<void> {
  const query = getValidated<ListOrganizationsQuery>(req, "query");
  const principal = requirePrincipal(req);

  const data = await organizationService.listOrganizations(principal.user.id, query);
  sendSuccess(res, data);
}

export async function get(req: Request, res: Response): Promise<void> {
  const params = getValidated<OrganizationParams>(req, "params");
  const principal = requirePrincipal(req);

  const data = await organizationService.getOrganization(
    params.organizationId,
    principal
  );
  sendSuccess(res, data, 200, "Organization retrieved");
}

export async function update(req: Request, res: Response): Promise<void> {
  const params = getValidated<OrganizationParams>(req, "params");
  const input = getValidated<UpdateOrganizationInput>(req, "body");
  const principal = requirePrincipal(req);
  const user = requireUser(req);

  const data = await organizationService.updateOrganization(
    params.organizationId,
    input,
    principal,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 200, "Organization updated");
}

export async function archive(req: Request, res: Response): Promise<void> {
  const params = getValidated<OrganizationParams>(req, "params");
  const principal = requirePrincipal(req);
  const user = requireUser(req);

  const data = await organizationService.archiveOrganization(
    params.organizationId,
    principal,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 200, "Organization archived");
}

export async function restore(req: Request, res: Response): Promise<void> {
  const params = getValidated<OrganizationParams>(req, "params");
  const principal = requirePrincipal(req);
  const user = requireUser(req);

  const data = await organizationService.restoreOrganization(
    params.organizationId,
    principal,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 200, "Organization restored");
}

export async function members(req: Request, res: Response): Promise<void> {
  const params = getValidated<OrganizationParams>(req, "params");
  const principal = requirePrincipal(req);

  const data: MembershipResponse[] = await organizationService.listMembers(
    params.organizationId,
    principal
  );
  sendSuccess(res, data, 200, "Members retrieved");
}