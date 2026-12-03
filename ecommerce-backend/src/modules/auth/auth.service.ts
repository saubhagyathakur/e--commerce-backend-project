import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import type { AppConfig } from '../../config/env.js';
import { type DbClient, withTransaction } from '../../db/connection.js';
import type { UserRole } from '../../types/express.js';
import { generateId, normalizeEmail, sha256 } from '../../utils/crypto.js';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../../utils/errors.js';

interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  phone: string | null;
  role: UserRole;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface RefreshTokenRecord {
  id: string;
  user_id: string;
  token_hash: string;
  family_id: string;
  expires_at: string;
  revoked_at: string | null;
  replaced_by: string | null;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export function toPublicUser(row: UserRecord): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    role: row.role,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseDurationMs(expr: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/.exec(expr.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return amount * (multipliers[unit!] ?? 1000);
}

export class AuthService {
  constructor(
    private readonly db: DbClient,
    private readonly config: AppConfig,
  ) {}

  private signAccessToken(user: { id: string; role: UserRole }): string {
    return jwt.sign(
      { sub: user.id, role: user.role, type: 'access', jti: generateId() },
      this.config.JWT_ACCESS_SECRET,
      { expiresIn: this.config.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'] },
    );
  }

  private signRefreshToken(userId: string, familyId: string): string {
    return jwt.sign(
      { sub: userId, familyId, type: 'refresh', jti: generateId() },
      this.config.JWT_REFRESH_SECRET,
      { expiresIn: this.config.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'] },
    );
  }

  private issueTokenPair(user: UserRecord, existingFamilyId?: string) {
    const familyId = existingFamilyId ?? generateId();
    const accessToken = this.signAccessToken({ id: user.id, role: user.role });
    const refreshToken = this.signRefreshToken(user.id, familyId);
    const tokenId = generateId();
    const refreshTtlMs = parseDurationMs(this.config.JWT_REFRESH_EXPIRES_IN, 7 * 86_400_000);
    const expiresAt = new Date(Date.now() + refreshTtlMs).toISOString();

    this.db
      .prepare(
        `INSERT INTO refresh_tokens (id, user_id, token_hash, family_id, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(tokenId, user.id, sha256(refreshToken), familyId, expiresAt);

    return {
      accessToken,
      refreshToken,
      tokenId,
      expiresIn: this.config.JWT_ACCESS_EXPIRES_IN,
    };
  }

  async register(input: { email: string; password: string; name: string; phone?: string }) {
    const email = normalizeEmail(input.email);
    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const userId = generateId();

    const tokens = withTransaction(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO users (id, email, password_hash, name, phone, role, is_active)
           VALUES (?, ?, ?, ?, ?, 'customer', 1)`,
        )
        .run(userId, email, passwordHash, input.name.trim(), input.phone ?? null);

      const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as UserRecord;
      const issued = this.issueTokenPair(user);
      return {
        user: toPublicUser(user),
        tokens: {
          accessToken: issued.accessToken,
          refreshToken: issued.refreshToken,
          expiresIn: issued.expiresIn,
        },
      };
    });

    return tokens;
  }

  async login(input: { email: string; password: string }) {
    const email = normalizeEmail(input.email);
    const user = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRecord | undefined;

    // Constant-time mitigation when user does not exist
    const dummyHash = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8r2b0Y1K9dV9e3l5yF1n3m6G7H8I9K';
    const validPassword = await bcrypt.compare(input.password, user ? user.password_hash : dummyHash);

    if (!user || !validPassword) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }
    if (user.is_active !== 1) {
      throw new ForbiddenError('Account is suspended', 'ACCOUNT_SUSPENDED');
    }

    const issued = this.issueTokenPair(user);
    return {
      user: toPublicUser(user),
      tokens: {
        accessToken: issued.accessToken,
        refreshToken: issued.refreshToken,
        expiresIn: issued.expiresIn,
      },
    };
  }

  refresh(refreshToken: string) {
    let payload: { sub?: string; familyId?: string; type?: string };
    try {
      payload = jwt.verify(refreshToken, this.config.JWT_REFRESH_SECRET) as {
        sub?: string;
        familyId?: string;
        type?: string;
      };
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
    }

    if (!payload.sub || !payload.familyId || payload.type !== 'refresh') {
      throw new UnauthorizedError('Invalid refresh token payload', 'INVALID_REFRESH_TOKEN');
    }

    const tokenHash = sha256(refreshToken);

    const result = withTransaction(this.db, () => {
      const record = this.db
        .prepare('SELECT * FROM refresh_tokens WHERE token_hash = ?')
        .get(tokenHash) as RefreshTokenRecord | undefined;

      if (!record) {
        return { error: new UnauthorizedError('Refresh token not recognized', 'INVALID_REFRESH_TOKEN') } as const;
      }

      // Token reuse detection: if a previously rotated/revoked token is replayed, revoke the entire family
      if (record.revoked_at !== null) {
        this.db
          .prepare(
            `UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, datetime('now'))
             WHERE family_id = ?`,
          )
          .run(record.family_id);
        return {
          error: new UnauthorizedError('Refresh token reuse detected; session revoked', 'TOKEN_REUSE_DETECTED'),
        } as const;
      }

      if (new Date(record.expires_at).getTime() <= Date.now()) {
        return { error: new UnauthorizedError('Refresh token expired', 'REFRESH_TOKEN_EXPIRED') } as const;
      }

      const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(record.user_id) as
        | UserRecord
        | undefined;
      if (!user || user.is_active !== 1) {
        return { error: new UnauthorizedError('User account unavailable', 'ACCOUNT_UNAVAILABLE') } as const;
      }

      const issued = this.issueTokenPair(user, record.family_id);
      this.db
        .prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now'), replaced_by = ? WHERE id = ?`)
        .run(issued.tokenId, record.id);

      return {
        data: {
          user: toPublicUser(user),
          tokens: {
            accessToken: issued.accessToken,
            refreshToken: issued.refreshToken,
            expiresIn: issued.expiresIn,
          },
        },
      } as const;
    });

    if ('error' in result) {
      throw result.error;
    }
    return result.data;
  }

  logout(userId: string, input: { refreshToken?: string; allDevices?: boolean }) {
    if (input.allDevices) {
      this.db
        .prepare(`UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, datetime('now')) WHERE user_id = ?`)
        .run(userId);
      return { revokedAll: true };
    }

    if (input.refreshToken) {
      const hash = sha256(input.refreshToken);
      this.db
        .prepare(
          `UPDATE refresh_tokens
           SET revoked_at = COALESCE(revoked_at, datetime('now'))
           WHERE token_hash = ? AND user_id = ?`,
        )
        .run(hash, userId);
    }

    return { loggedOut: true };
  }
}
