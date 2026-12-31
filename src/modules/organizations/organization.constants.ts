export const DEFAULT_ORGANIZATION_ROLE_CODE = "ADMIN";
export const DEFAULT_ORGANIZATION_ROLE_NAME = "Administrator";

export const ORGANIZATION_STATUSES = ["ACTIVE", "SUSPENDED", "CLOSED", "ARCHIVED"] as const;

export const BUSINESS_TYPES = ["RETAIL", "WHOLESALE", "ECOMMERCE", "HYBRID", "OTHER"] as const;

export const ORGANIZATION_SORT_FIELDS = ["createdAt", "updatedAt", "name"] as const;

export const ORGANIZATION_NOT_FOUND = "Organization not found";
export const ORGANIZATION_ALREADY_ARCHIVED = "Organization is already archived";
export const ORGANIZATION_NOT_ARCHIVED = "Organization is not archived";
export const ORGANIZATION_BLOCKED = "Archived or inactive organizations cannot be modified";

export const MAX_SEARCH_LENGTH = 100;