import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { Paginated, User, UsersRow, UsersUpdate } from '@bluetech/shared';
import type { AuthUser } from '../auth/auth.types.js';
import { assertDeleted } from '../common/delete.js';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';
import type { CreateUserBody, UpdateUserBody, UserQuery } from './users.dto.js';

/** Every column except `password`. The hash only leaves this service via findCredentials. */
const USER_COLUMNS = 'id, email, role, full_name, must_change_password, created_at';
export const BCRYPT_ROUNDS = 10;
const NOT_FOUND = 'User not found';

@Injectable()
export class UsersService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  async findAll(query: UserQuery): Promise<Paginated<User>> {
    const range = pageRange(query);
    let q = this.db
      .from('users')
      .select(USER_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(range.from, range.to);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) q = q.ilike('email', `%${search}%`);
    if (query.role) q = q.eq('role', query.role);
    return toPaginated(await q, range);
  }

  async findOne(id: string): Promise<User> {
    return unwrap(
      await this.db.from('users').select(USER_COLUMNS).eq('id', id).single(),
      NOT_FOUND,
    );
  }

  /** For login only: includes the password hash. Null when no such email. */
  async findCredentials(email: string): Promise<UsersRow | null> {
    const res = await this.db
      .from('users')
      .select('*')
      .eq('email', email.toLowerCase())
      .maybeSingle();
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  async create(body: CreateUserBody): Promise<User> {
    const password = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
    return unwrap(
      await this.db
        .from('users')
        .insert({
          email: body.email.toLowerCase(),
          password,
          role: body.role,
          full_name: body.full_name?.trim() || null,
          // Admin-chosen passwords are temporary: the user picks their own at first login.
          must_change_password: true,
        })
        .select(USER_COLUMNS)
        .single(),
    );
  }

  async update(id: string, body: UpdateUserBody, caller: AuthUser): Promise<User> {
    if (id === caller.id && body.role !== undefined && body.role !== caller.role) {
      throw new ForbiddenException('You cannot change your own role');
    }
    const patch: UsersUpdate = {};
    if (body.email !== undefined) patch.email = body.email.toLowerCase();
    if (body.role !== undefined) patch.role = body.role;
    if (body.full_name !== undefined) patch.full_name = body.full_name?.trim() || null;
    if (body.password !== undefined) {
      patch.password = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
      patch.must_change_password = true;
    }
    if (Object.keys(patch).length === 0) throw new BadRequestException('Nothing to update');
    return unwrap(
      await this.db.from('users').update(patch).eq('id', id).select(USER_COLUMNS).single(),
      NOT_FOUND,
    );
  }

  /** Self-service password change; clears the "must change password" flag. */
  async changePassword(id: string, current: string, next: string): Promise<User> {
    const res = await this.db.from('users').select('password').eq('id', id).single();
    if (res.error || !res.data) throw new ForbiddenException('Account not found');
    if (!(await bcrypt.compare(current, res.data.password))) {
      throw new BadRequestException('Your current password is incorrect');
    }
    if (current === next) throw new BadRequestException('Choose a password you have not used here');
    return unwrap(
      await this.db
        .from('users')
        .update({ password: await bcrypt.hash(next, BCRYPT_ROUNDS), must_change_password: false })
        .eq('id', id)
        .select(USER_COLUMNS)
        .single(),
    );
  }

  async remove(id: string, caller: AuthUser): Promise<void> {
    if (id === caller.id) throw new ForbiddenException('You cannot delete your own account');
    assertDeleted(await this.db.from('users').delete().eq('id', id).select('id'), NOT_FOUND);
  }
}
