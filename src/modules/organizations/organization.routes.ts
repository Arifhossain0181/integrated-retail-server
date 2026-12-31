import { Router } from "express";

import { asyncHandler } from "../../common/middleware/async-handler.js";
import { validate } from "../../common/middleware/validate.js";
import { authenticateRequest } from "../../common/security/request-auth.js";
import {
  loadPrincipal,
  requireActiveOrg,
  requireMembership,
  requireRole,
} from "../../common/security/principal.js";
import * as controller from "./organization.controller.js";
import {
  createOrganizationSchema,
  listOrganizationsQuerySchema,
  organizationParamsSchema,
  updateOrganizationSchema,
} from "./organization.validation.js";

const router = Router();

router.post(
  "/",
  authenticateRequest,
  validate(createOrganizationSchema),
  asyncHandler(controller.create)
);

router.get(
  "/",
  authenticateRequest,
  loadPrincipal,
  validate(listOrganizationsQuerySchema, "query"),
  asyncHandler(controller.list)
);

router.get(
  "/:organizationId",
  authenticateRequest,
  loadPrincipal,
  validate(organizationParamsSchema, "params"),
  requireMembership(),
  asyncHandler(controller.get)
);

router.patch(
  "/:organizationId",
  authenticateRequest,
  loadPrincipal,
  validate(organizationParamsSchema, "params"),
  requireMembership(),
  requireRole("ADMIN"),
  requireActiveOrg,
  validate(updateOrganizationSchema),
  asyncHandler(controller.update)
);

router.post(
  "/:organizationId/archive",
  authenticateRequest,
  loadPrincipal,
  validate(organizationParamsSchema, "params"),
  requireMembership(),
  requireRole("ADMIN"),
  asyncHandler(controller.archive)
);

router.post(
  "/:organizationId/restore",
  authenticateRequest,
  loadPrincipal,
  validate(organizationParamsSchema, "params"),
  requireMembership(),
  requireRole("ADMIN"),
  asyncHandler(controller.restore)
);

router.get(
  "/:organizationId/members",
  authenticateRequest,
  loadPrincipal,
  validate(organizationParamsSchema, "params"),
  requireMembership(),
  asyncHandler(controller.members)
);

export default router;