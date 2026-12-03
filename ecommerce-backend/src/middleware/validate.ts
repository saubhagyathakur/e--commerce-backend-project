import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { BadRequestError } from '../utils/errors.js';

export interface ValidationSchemas<
  TBody extends ZodTypeAny = ZodTypeAny,
  TQuery extends ZodTypeAny = ZodTypeAny,
  TParams extends ZodTypeAny = ZodTypeAny,
> {
  body?: TBody;
  query?: TQuery;
  params?: TParams;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const details: Array<{ field: string; message: string; code: string }> = [];

    let parsedBody: unknown = req.body;
    let parsedQuery: unknown = req.query;
    let parsedParams: unknown = req.params;

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: ['params', ...issue.path].join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        parsedParams = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: ['query', ...issue.path].join('.'),
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        parsedQuery = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: issue.path.length > 0 ? issue.path.join('.') : 'body',
            message: issue.message,
            code: issue.code,
          });
        }
      } else {
        parsedBody = result.data;
      }
    }

    if (details.length > 0) {
      throw new BadRequestError('Validation failed', details, 'VALIDATION_ERROR');
    }

    req.validated = {
      body: parsedBody,
      query: parsedQuery,
      params: parsedParams,
    };
    next();
  };
}
