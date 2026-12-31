import { z } from "zod";

import {
  BUSINESS_TYPES,
  ORGANIZATION_SORT_FIELDS,
  ORGANIZATION_STATUSES,
} from "./organization.constants.js";
import {
  branchCodeSchema,
  countryCodeSchema,
  currencyCodeSchema,
  phoneSchema,
  timeZoneSchema,
} from "../../common/validation/common.js";
import { DEFAULT_LIMIT, DEFAULT_PAGE, MAX_LIMIT } from "../../common/pagination/pagination.js";

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must contain only lowercase letters, numbers, and hyphens");

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
});

const organizationFields = () => ({
  name: z.string().trim().min(2).max(150),
  legalName: z.string().trim().min(2).max(200).optional(),
  businessType: z.enum(BUSINESS_TYPES),
  phone: phoneSchema,
  email: z.email().max(254).optional(),
  country: countryCodeSchema,
  defaultCurrency: currencyCodeSchema,
  timezone: timeZoneSchema,
});

const createExtras = () => ({
  slug: slugSchema.optional(),
  businessType: z.enum(BUSINESS_TYPES).default("RETAIL"),
  country: countryCodeSchema.default("BD"),
  defaultCurrency: currencyCodeSchema.default("BDT"),
  timezone: timeZoneSchema.default("Asia/Dhaka"),
});

export const createOrganizationSchema = z
  .object({
    ...organizationFields(),
    ...createExtras(),
  })
  .strict();

export const updateOrganizationSchema = z.object(organizationFields()).partial().strict();

export const organizationParamsSchema = z
  .object({
    organizationId: z.string().uuid(),
  })
  .strict();

export const listOrganizationsQuerySchema = paginationSchema
  .extend({
    search: z.string().trim().min(1).max(100).optional(),
    status: z.enum(ORGANIZATION_STATUSES).optional(),
    sort: z
      .string()
      .regex(/^-?(createdAt|updatedAt|name)$/, "Invalid sort field")
      .optional(),
  })
  .strict();

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type OrganizationParams = z.infer<typeof organizationParamsSchema>;
export type ListOrganizationsQuery = z.infer<typeof listOrganizationsQuerySchema>;