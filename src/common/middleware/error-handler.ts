import type { NextFunction, Request, Response } from "express";

import { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../errors/api-error.js";

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof ApiError) {
    res.status(error.status).json({
      success: false,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        res.status(409).json({ success: false, message: "Resource already exists" });
        return;
      case "P2025":
        res.status(404).json({ success: false, message: "Resource not found" });
        return;
      case "P2003":
        res.status(422).json({
          success: false,
          message: "Referenced resource does not exist or violates a tenant constraint",
        });
        return;
      case "P2000":
        res.status(422).json({ success: false, message: "Value violates a database constraint" });
        return;
      default:
        break;
    }
  }

  console.error("[unhandled error]", error);
  res.status(500).json({ success: false, message: "Internal server error" });
}