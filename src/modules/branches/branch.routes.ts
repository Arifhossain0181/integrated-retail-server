import { Router } from "express";

import { asyncHandler } from "../../common/middleware/async-handler.js";
import { validate } from "../../common/middleware/validate.js";
import { authenticateRequest } from "../../common/security/request-auth.js";
import {
  loadPrincipal,
  requireActiveOrg,
  requireAdminOrBranchManager,
  requireMembership,
  requireRole,
} from "../../common/security/principal.js";
import * as controller from "./branch.controller.js";
import {
  createBranchSchema,
  listBranchesQuerySchema,
  organizationParamsSchema,
  updateBranchSchema,
  branchParamsSchema,
} from "./branch.validation.js";

const router = Router();

router.post(
  "/:organizationId/branches",
  authenticateRequest,
  loadPrincipal,
  validate(organizationParamsSchema, "params"),
  requireMembership(),
  requireRole("ADMIN"),
  requireActiveOrg,
  validate(createBranchSchema),
  asyncHandler(controller.create)
);

router.get(
  "/:organizationId/branches",
  authenticateRequest,
  loadPrincipal,
  validate(organizationParamsSchema, "params"),
  requireMembership(),
  validate(listBranchesQuerySchema, "query"),
  asyncHandler(controller.list)
);

router.get(
  "/:organizationId/branches/:branchId",
  authenticateRequest,
  loadPrincipal,
  validate(branchParamsSchema, "params"),
  requireMembership(),
  asyncHandler(controller.get)
);

router.patch(
  "/:organizationId/branches/:branchId",
  authenticateRequest,
  loadPrincipal,
  validate(branchParamsSchema, "params"),
  requireMembership(),
  requireAdminOrBranchManager("branchId"),
  validate(updateBranchSchema),
  asyncHandler(controller.update)
);

router.post(
  "/:organizationId/branches/:branchId/archive",
  authenticateRequest,
  loadPrincipal,
  validate(branchParamsSchema, "params"),
  requireMembership(),
  requireAdminOrBranchManager("branchId"),
  asyncHandler(controller.archive)
);

router.post(
  "/:organizationId/branches/:branchId/restore",
  authenticateRequest,
  loadPrincipal,
  validate(branchParamsSchema, "params"),
  requireMembership(),
  requireAdminOrBranchManager("branchId"),
  asyncHandler(controller.restore)
);

router.patch(
  "/:organizationId/branches/:branchId/default",
  authenticateRequest,
  loadPrincipal,
  validate(branchParamsSchema, "params"),
  requireMembership(),
  requireAdminOrBranchManager("branchId"),
  asyncHandler(controller.setDefault)
);

router.get(
  "/:organizationId/branches/:branchId/statistics",
  authenticateRequest,
  loadPrincipal,
  validate(branchParamsSchema, "params"),
  requireMembership(),
  requireAdminOrBranchManager("branchId"),
  asyncHandler(controller.statistics)
);

export default router;