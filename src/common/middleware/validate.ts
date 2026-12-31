import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";

export type ValidatedSource = "body" | "query" | "params";

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

export function validate<T>(schema: z.ZodType<T>, source: ValidatedSource = "body") {
  return (req: Request, res: Response, next: NextFunction): void => {
    const input = source === "body" ? req.body : source === "query" ? req.query : req.params;
    const result = schema.safeParse(input);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
      return;
    }

    const validated = req.validated ?? {};
    if (source === "body") {
      validated.body = result.data;
    } else if (source === "query") {
      validated.query = result.data;
    } else {
      validated.params = result.data;
    }
    req.validated = validated;
    next();
  };
}

export function getValidated<T>(req: Request, source: ValidatedSource): T {
  const value = req.validated?.[source];
  if (value === undefined) {
    throw new Error(`Missing validated ${source}`);
  }
  return value as T;
}