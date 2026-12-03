import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { AppConfig } from '../config/env.js';
import type { DbClient } from '../db/connection.js';
import type { UserRole } from '../types/express.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  type: string;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  is_active: number;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.header('authorization');
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    throw new UnauthorizedError('Invalid Authorization header format', 'INVALID_AUTH_HEADER');
  }
  return token.trim();
}

function verifyUserFromToken(db: DbClient, config: AppConfig, token: string) {
  let decoded: AccessTokenPayload;
  try {
    decoded = jwt.verify(token, config.JWT_ACCESS_SECRET) as AccessTokenPayload;
  } catch {
    throw new UnauthorizedError('Invalid or expired access token', 'INVALID_TOKEN');
  }

  if (!decoded?.sub || decoded.type !== 'access') {
    throw new UnauthorizedError('Invalid access token payload', 'INVALID_TOKEN');
  }

  const user = db
    .prepare('SELECT id, email, name, role, is_active FROM users WHERE id = ?')
    .get(decoded.sub) as UserRow | undefined;

  if (!user) {
    throw new UnauthorizedError('User account no longer exists', 'USER_NOT_FOUND');
  }
  if (user.is_active !== 1) {
    throw new ForbiddenError('Account is suspended', 'ACCOUNT_SUSPENDED');
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export function createAuthMiddleware(db: DbClient, config: AppConfig) {
  const authenticate: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedError('Authentication token is required', 'MISSING_TOKEN');
    }
    req.user = verifyUserFromToken(db, config, token);
    next();
  };

  const optionalAuthenticate: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (token) {
      req.user = verifyUserFromToken(db, config, token);
    }
    next();
  };

  const requireRole = (...roles: UserRole[]): RequestHandler => {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      if (!roles.includes(req.user.role)) {
        throw new ForbiddenError('Insufficient permissions for this resource');
      }
      next();
    };
  };

  return { authenticate, optionalAuthenticate, requireRole };
}
