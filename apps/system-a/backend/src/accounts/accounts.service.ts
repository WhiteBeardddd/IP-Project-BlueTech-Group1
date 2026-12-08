import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type {
  AccountStatus,
  AccountsRow,
  ApplicantSummary,
  JobBoardAccount,
  Paginated,
} from '@bluetech/shared';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';

/** Every column except `password`. */
export const ACCOUNT_COLUMNS =
  'id, email, full_name, role, status, contact_number, headline, location, created_at, last_login_at, archived_at';
export const BCRYPT_ROUNDS = 10;
const NOT_FOUND = 'Account not found';

@Injectable()
export class AccountsService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  async findOne(id: string): Promise<JobBoardAccount> {
    return unwrap(await this.db.from('accounts').select(ACCOUNT_COLUMNS).eq('id', id).is('archived_at', null).single(), NOT_FOUND);
  }

  /** For login only: includes the password hash. */
  async findCredentials(email: string): Promise<AccountsRow | null> {
    const res = await this.db.from('accounts').select('*').eq('email', email.toLowerCase()).is('archived_at', null).maybeSingle();
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  async registerApplicant(body: {
    email: string;
    password: string;
    full_name: string;
    contact_number?: string | null;
  }): Promise<JobBoardAccount> {
    const res = await this.db
      .from('accounts')
      .insert({
        email: body.email.toLowerCase(),
        password: await bcrypt.hash(body.password, BCRYPT_ROUNDS),
        full_name: body.full_name.trim(),
        contact_number: body.contact_number?.trim() || null,
        role: 'APPLICANT',
        status: 'ACTIVE',
      })
      .select(ACCOUNT_COLUMNS)
      .single();
    if (res.error?.code === '23505') throw new ConflictException('An account with this email already exists');
    return unwrap(res);
  }

  async touchLogin(id: string): Promise<void> {
    await this.db.from('accounts').update({ last_login_at: new Date().toISOString() }).eq('id', id);
  }

  async archiveApplicant(id: string, password: string): Promise<void> {
    const row = unwrap(
      await this.db.from('accounts').select('*').eq('id', id).is('archived_at', null).single(),
      NOT_FOUND,
    );
    if (row.role !== 'APPLICANT') throw new ForbiddenException('Only applicants can delete their own account');
    if (!(await bcrypt.compare(password, row.password))) {
      throw new BadRequestException('The current password is incorrect');
    }
    // One update archives the account and frees its email; related history keeps the old account ID.
    unwrap(await this.db.from('accounts').update({
      archived_at: new Date().toISOString(),
      status: 'SUSPENDED',
      password: await bcrypt.hash(randomUUID(), BCRYPT_ROUNDS),
    }).eq('id', id).eq('role', 'APPLICANT').is('archived_at', null).select('id').single(), NOT_FOUND);
  }

  async updateProfile(
    id: string,
    patch: { full_name?: string; contact_number?: string | null; headline?: string | null; location?: string | null },
  ): Promise<JobBoardAccount> {
    const clean = Object.fromEntries(
      // DTO instances carry every optional field as undefined; drop those so only sent fields count.
      Object.entries(patch)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v]),
    ) as Partial<Pick<JobBoardAccount, 'full_name' | 'contact_number' | 'headline' | 'location'>>;
    if (Object.keys(clean).length === 0) throw new BadRequestException('Nothing to update');
    if ('full_name' in clean && !clean.full_name) throw new BadRequestException('Name cannot be empty');
    return unwrap(
      await this.db.from('accounts').update(clean).eq('id', id).is('archived_at', null).select(ACCOUNT_COLUMNS).single(),
      NOT_FOUND,
    );
  }

  // ---------- portal admin ----------

  async listApplicants(query: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: AccountStatus;
  }): Promise<Paginated<ApplicantSummary>> {
    const range = pageRange(query);
    let q = this.db
      .from('accounts')
      .select(`${ACCOUNT_COLUMNS}, applications(count)`, { count: 'exact' })
      .eq('role', 'APPLICANT')
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .range(range.from, range.to);
    if (query.status) q = q.eq('status', query.status);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) q = q.or(`full_name.ilike.%${search}%,email.ilike.%${search}%`);
    const page = toPaginated(await q, range) as unknown as Paginated<
      JobBoardAccount & { applications: { count: number }[] }
    >;
    return {
      ...page,
      data: page.data.map(({ applications, ...a }) => ({
        ...a,
        application_count: applications?.[0]?.count ?? 0,
      })),
    };
  }

  async setStatus(id: string, status: AccountStatus, callerId: string): Promise<JobBoardAccount> {
    if (id === callerId) throw new ForbiddenException('You cannot change your own status');
    const account = await this.findOne(id);
    if (account.role !== 'APPLICANT') throw new ForbiddenException('Only applicant accounts can be suspended');
    return unwrap(
      await this.db.from('accounts').update({ status }).eq('id', id).is('archived_at', null).select(ACCOUNT_COLUMNS).single(),
      NOT_FOUND,
    );
  }
}
