import { ApiError } from "../errors/api-error.js";

export function parseOrderBy(
  sort: string | undefined,
  allowedFields: readonly string[],
  defaultField: string,
  defaultDirection: "asc" | "desc" = "desc"
): Record<string, "asc" | "desc"> {
  if (!sort) {
    return { [defaultField]: defaultDirection };
  }

  const descending = sort.startsWith("-");
  const field = descending ? sliceOne(sort) : sort;

  if (!allowedFields.includes(field)) {
    throw new ApiError(400, "Invalid sort field");
  }

  return { [field]: descending ? "desc" : "asc" };
}

function sliceOne(value: string): string {
  return value.slice(1);
}