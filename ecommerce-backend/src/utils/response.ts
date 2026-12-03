import type { Response } from 'express';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: Record<string, unknown> | PaginationMeta,
): void {
  const payload: { success: true; data: T; meta?: unknown } = {
    success: true,
    data,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  res.status(statusCode).json(payload);
}
