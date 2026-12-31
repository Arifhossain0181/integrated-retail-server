import type { Request, Response } from "express";

import { requestAuditContext } from "../../common/audit/audit.js";
import { unauthorized } from "../../common/errors/api-error.js";
import { getValidated } from "../../common/middleware/validate.js";
import { sendSuccess } from "../../common/response/response.js";
import * as branchService from "./branch.service.js";
import type {
  BranchParams,
  CreateBranchInput,
  ListBranchesQuery,
  UpdateBranchInput,
} from "./branch.validation.js";

function requireUser(req: Request) {
  const user = req.authSession?.user;
  if (!user) {
    throw unauthorized();
  }
  return user;
}

export async function create(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const input = getValidated<CreateBranchInput>(req, "body");
  const user = requireUser(req);

  const data = await branchService.createBranch(
    params.organizationId,
    input,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 201, "Branch created");
}

export async function list(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const query = getValidated<ListBranchesQuery>(req, "query");
  const data = await branchService.listBranches(params.organizationId, query);
  sendSuccess(res, data);
}

export async function get(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const data = await branchService.getBranch(params.organizationId, params.branchId);
  sendSuccess(res, data, 200, "Branch retrieved");
}

export async function update(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const input = getValidated<UpdateBranchInput>(req, "body");
  const user = requireUser(req);

  const data = await branchService.updateBranch(
    params.organizationId,
    params.branchId,
    input,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 200, "Branch updated");
}

export async function archive(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const user = requireUser(req);

  const data = await branchService.archiveBranch(
    params.organizationId,
    params.branchId,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 200, "Branch archived");
}

export async function restore(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const user = requireUser(req);

  const data = await branchService.restoreBranch(
    params.organizationId,
    params.branchId,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 200, "Branch restored");
}

export async function setDefault(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const user = requireUser(req);

  const data = await branchService.setDefaultBranch(
    params.organizationId,
    params.branchId,
    requestAuditContext(req, user.id)
  );
  sendSuccess(res, data, 200, "Default branch updated");
}

export async function statistics(req: Request, res: Response): Promise<void> {
  const params = getValidated<BranchParams>(req, "params");
  const data = await branchService.getBranchStatistics(
    params.organizationId,
    params.branchId
  );
  sendSuccess(res, data, 200, "Branch statistics retrieved");
}