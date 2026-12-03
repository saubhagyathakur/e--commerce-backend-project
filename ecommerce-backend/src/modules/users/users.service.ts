import bcrypt from 'bcryptjs';
import { type DbClient, withTransaction } from '../../db/connection.js';
import type { UserRole } from '../../types/express.js';
import { generateId } from '../../utils/crypto.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { type PublicUser, toPublicUser } from '../auth/auth.service.js';

interface AddressRow {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  is_default: number;
  created_at: string;
  updated_at: string;
}

export interface AddressDto {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

function toAddressDto(row: AddressRow): AddressDto {
  return {
    id: row.id,
    label: row.label,
    recipientName: row.recipient_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    country: row.country,
    isDefault: row.is_default === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class UsersService {
  constructor(private readonly db: DbClient) {}

  getProfile(userId: string): PublicUser {
    const user = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!user) throw new NotFoundError('User');
    return toPublicUser(user);
  }

  updateProfile(userId: string, input: { name?: string; phone?: string | null }): PublicUser {
    const current = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    if (!current) throw new NotFoundError('User');

    const name = input.name !== undefined ? input.name.trim() : current.name;
    const phone = input.phone !== undefined ? input.phone : current.phone;

    this.db
      .prepare(`UPDATE users SET name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(name, phone, userId);

    const updated = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
    return toPublicUser(updated);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = this.db.prepare('SELECT id, password_hash FROM users WHERE id = ?').get(userId) as
      | { id: string; password_hash: string }
      | undefined;
    if (!user) throw new NotFoundError('User');

    const matches = await bcrypt.compare(currentPassword, user.password_hash);
    if (!matches) {
      throw new BadRequestError('Current password is incorrect', undefined, 'INVALID_CURRENT_PASSWORD');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestError('New password must differ from current password', undefined, 'PASSWORD_UNCHANGED');
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    withTransaction(this.db, () => {
      this.db
        .prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(newHash, userId);
      // Revoke existing refresh tokens on password change
      this.db
        .prepare(`UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, datetime('now')) WHERE user_id = ?`)
        .run(userId);
    });
  }

  listAddresses(userId: string): AddressDto[] {
    const rows = this.db
      .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
      .all(userId) as unknown as AddressRow[];
    return rows.map(toAddressDto);
  }

  createAddress(
    userId: string,
    input: {
      label: string;
      recipientName: string;
      phone: string;
      line1: string;
      line2?: string | null;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      isDefault: boolean;
    },
  ): AddressDto {
    const id = generateId();
    return withTransaction(this.db, () => {
      const existingCount = (
        this.db.prepare('SELECT COUNT(*) AS count FROM addresses WHERE user_id = ?').get(userId) as {
          count: number;
        }
      ).count;

      const makeDefault = input.isDefault || existingCount === 0;
      if (makeDefault) {
        this.db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(userId);
      }

      this.db
        .prepare(
          `INSERT INTO addresses
           (id, user_id, label, recipient_name, phone, line1, line2, city, state, postal_code, country, is_default)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          userId,
          input.label,
          input.recipientName,
          input.phone,
          input.line1,
          input.line2 ?? null,
          input.city,
          input.state,
          input.postalCode,
          input.country,
          makeDefault ? 1 : 0,
        );

      const row = this.db.prepare('SELECT * FROM addresses WHERE id = ?').get(id) as unknown as AddressRow;
      return toAddressDto(row);
    });
  }

  updateAddress(
    userId: string,
    addressId: string,
    input: Partial<{
      label: string;
      recipientName: string;
      phone: string;
      line1: string;
      line2: string | null;
      city: string;
      state: string;
      postalCode: string;
      country: string;
      isDefault: boolean;
    }>,
  ): AddressDto {
    return withTransaction(this.db, () => {
      const existing = this.db
        .prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?')
        .get(addressId, userId) as AddressRow | undefined;
      if (!existing) throw new NotFoundError('Address');

      if (input.isDefault === true) {
        this.db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(userId);
      }

      this.db
        .prepare(
          `UPDATE addresses SET
             label = ?,
             recipient_name = ?,
             phone = ?,
             line1 = ?,
             line2 = ?,
             city = ?,
             state = ?,
             postal_code = ?,
             country = ?,
             is_default = ?,
             updated_at = datetime('now')
           WHERE id = ? AND user_id = ?`,
        )
        .run(
          input.label ?? existing.label,
          input.recipientName ?? existing.recipient_name,
          input.phone ?? existing.phone,
          input.line1 ?? existing.line1,
          input.line2 !== undefined ? input.line2 : existing.line2,
          input.city ?? existing.city,
          input.state ?? existing.state,
          input.postalCode ?? existing.postal_code,
          input.country ?? existing.country,
          input.isDefault !== undefined ? (input.isDefault ? 1 : 0) : existing.is_default,
          addressId,
          userId,
        );

      const updated = this.db.prepare('SELECT * FROM addresses WHERE id = ?').get(addressId) as unknown as AddressRow;
      return toAddressDto(updated);
    });
  }

  deleteAddress(userId: string, addressId: string): void {
    withTransaction(this.db, () => {
      const existing = this.db
        .prepare('SELECT id, is_default FROM addresses WHERE id = ? AND user_id = ?')
        .get(addressId, userId) as { id: string; is_default: number } | undefined;
      if (!existing) throw new NotFoundError('Address');

      this.db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(addressId, userId);

      if (existing.is_default === 1) {
        const nextDefault = this.db
          .prepare('SELECT id FROM addresses WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
          .get(userId) as { id: string } | undefined;
        if (nextDefault) {
          this.db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ?').run(nextDefault.id);
        }
      }
    });
  }

  adminListUsers(query: { page: number; limit: number; role?: UserRole; search?: string }) {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (query.role) {
      conditions.push('role = ?');
      params.push(query.role);
    }
    if (query.search) {
      conditions.push('(LOWER(email) LIKE ? OR LOWER(name) LIKE ?)');
      const term = `%${query.search.toLowerCase()}%`;
      params.push(term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (
      this.db.prepare(`SELECT COUNT(*) AS count FROM users ${whereClause}`).get(...params) as {
        count: number;
      }
    ).count;

    const offset = (query.page - 1) * query.limit;
    const rows = this.db
      .prepare(`SELECT * FROM users ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(...params, query.limit, offset) as any[];

    return {
      items: rows.map(toPublicUser),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  adminUpdateRole(actorId: string, targetUserId: string, role: UserRole): PublicUser {
    if (actorId === targetUserId && role !== 'admin') {
      throw new ForbiddenError('Admins cannot demote their own account', 'SELF_DEMOTION_FORBIDDEN');
    }
    const existing = this.db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) as any;
    if (!existing) throw new NotFoundError('User');

    this.db
      .prepare(`UPDATE users SET role = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(role, targetUserId);
    const updated = this.db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) as any;
    return toPublicUser(updated);
  }

  adminUpdateStatus(actorId: string, targetUserId: string, isActive: boolean): PublicUser {
    if (actorId === targetUserId && !isActive) {
      throw new ForbiddenError('Admins cannot suspend their own account', 'SELF_SUSPEND_FORBIDDEN');
    }
    const existing = this.db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) as any;
    if (!existing) throw new NotFoundError('User');

    withTransaction(this.db, () => {
      this.db
        .prepare(`UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(isActive ? 1 : 0, targetUserId);
      if (!isActive) {
        this.db
          .prepare(`UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, datetime('now')) WHERE user_id = ?`)
          .run(targetUserId);
      }
    });

    const updated = this.db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId) as any;
    return toPublicUser(updated);
  }
}
