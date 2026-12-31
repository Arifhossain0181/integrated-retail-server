export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown): ApiError {
  return new ApiError(400, message, details);
}

export function unauthorized(message = "Authentication required"): ApiError {
  return new ApiError(401, message);
}

export function forbidden(message = "Resource access denied"): ApiError {
  return new ApiError(403, message);
}

export function notFound(message = "Resource not found"): ApiError {
  return new ApiError(404, message);
}

export function conflict(message: string, details?: unknown): ApiError {
  return new ApiError(409, message, details);
}

export function unprocessable(message: string, details?: unknown): ApiError {
  return new ApiError(422, message, details);
}