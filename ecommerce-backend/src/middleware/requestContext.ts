import type { NextFunction, Request, Response } from 'express';
import { generateId } from '../utils/crypto.js';
import { logger } from '../utils/logger.js';

export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id');
  const requestId = incomingId && incomingId.trim().length > 0 ? incomingId.trim().slice(0, 64) : generateId();
  req.requestId = requestId;
  req.validated = { body: req.body, query: req.query, params: req.params };
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.info('http_request', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      userId: req.user?.id,
    });
  });

  next();
}
