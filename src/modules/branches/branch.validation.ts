import { z } from "zod";

import { DEFAULT_LIMIT, DEFAULT_PAGE, MAX_LIMIT } from "../../common/pagination/pagination.js";
import {
  branchCodeSchema,
  phoneSchema,
} from "../../common/validation/common.js";
import {
  BRANCH_CREATE_STATUSES,
  BRANCH_STATUSES,
  BRANCH_UPDATE_STATUSES,
} from "./branch.constants.js";

const addressFields = () => ({
  addressLine1: z.string().trim().min(1).max(250).optional(),
  addressLine2: z.string().trim().min(1).max(250).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  postalCode: z.string().trim().min(1).max(20).optional(),
});

const branchCoreFields = () => ({
  name: z.string().trim().min(2).max(150),
  code: branchCodeSchema,
  phone: phoneSchema,
  email: z.email().max(254).optional(),
  ...addressFields(),
});

export const createBranchSchema = z
  .object({
    ...branchCoreFields(),
    status: z.enum(BRANCH_CREATE_STATUSES).default("ACTIVE"),
  })
  .strict();

export const updateBranchSchema = z
  .object(branchCoreFields())
  .partial()
  .extend({
    status: z.enum(BRANCH_UPDATE_STATUSES).optional(),
  })
  .strict();

export const organizationParamsSchema = z
  .object({
    organizationId: z.string().uuid(),
  })
  .strict();

export const branchParamsSchema = z
  .object({
    organizationId: z.string().uuid(),
    branchId: z.string().uuid(),
  })
  .strict();

export const listBranchesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    search: z.string().trim().min(1).max(100).optional(),
    status: z.enum(BRANCH_STATUSES).optional(),
    sort: z
      .string()
      .regex(/^-?(createdAt|updatedAt|name|code)$/, "Invalid sort field")
      .optional(),
  })
  .strict();

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
export type BranchParams = z.infer<typeof branchParamsSchema>;
export type ListBranchesQuery = z.infer<typeof listBranchesQuerySchema>;