import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedData<T> {
  items: T[];
  pagination: PaginationMeta;
}

export function sendSuccess<T>(res: Response, data: T, status = 200, message = "OK"): void {
  res.status(status).json({
    success: true,
    message,
    data,
  });
}

export function sendPaginated<T>(
  res: Response,
  result: PaginatedData<T>,
  status = 200,
  message = "OK"
): void {
  sendSuccess(res, result, status, message);
}

export function sendNoContent(res: Response): void {
  res.status(204).send();
}