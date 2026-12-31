export const BRANCH_STATUSES = ["ACTIVE", "INACTIVE", "CLOSED", "ARCHIVED"] as const;

export const BRANCH_CREATE_STATUSES = ["ACTIVE", "INACTIVE"] as const;

export const BRANCH_UPDATE_STATUSES = ["ACTIVE", "INACTIVE"] as const;

export const BRANCH_SORT_FIELDS = ["createdAt", "updatedAt", "name", "code"] as const;

export const BRANCH_NOT_FOUND = "Branch not found";
export const BRANCH_ALREADY_ARCHIVED = "Branch is already archived";
export const BRANCH_ALREADY_ACTIVE = "Branch is already active";
export const BRANCH_MUST_BE_ACTIVE = "Only active branches can be set as default";
export const BRANCH_ARCHIVED_UPDATE = "Archived branches cannot be modified";
export const BRANCH_RESTRICTED = "Only active branches can be modified";