import { BadRequestException, Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type {
  AccountsRow,
  JobBoardAccount,
  Paginated,
  RecruiterAccountStatus,
  RegisterRecruiterDto,
} from '@bluetech/shared';
import { pageRange, sanitizeSearch, toPaginated } from '../common/pagination.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException, unwrap } from '../supabase/supabase-error.js';

/** Every column except `password`. */
export const ACCOUNT_COLUMNS = 'id, email, full_name, role, company_name, status, created_at';
export const BCRYPT_ROUNDS = 10;
const NOT_FOUND = 'Account not found';

@Injectable()
export class AccountsService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.db;
  }

  async findOne(id: string): Promise<JobBoardAccount> {
    return unwrap(
      await this.db.from('accounts').select(ACCOUNT_COLUMNS).eq('id', id).single(),
      NOT_FOUND,
    );
  }

  /** For login only: includes the password hash. Null when no such email. */
  async findCredentials(email: string): Promise<AccountsRow | null> {
    const res = await this.db
      .from('accounts')
      .select('*')
      .eq('email', email.toLowerCase())
      .maybeSingle();
    if (res.error) throw toHttpException(res.error);
    return res.data;
  }

  /** Self-registration: recruiters start PENDING until an admin activates them. */
  async registerRecruiter(body: RegisterRecruiterDto): Promise<JobBoardAccount> {
    return unwrap(
      await this.db
        .from('accounts')
        .insert({
          email: body.email.toLowerCase(),
          password: await bcrypt.hash(body.password, BCRYPT_ROUNDS),
          full_name: body.full_name.trim(),
          company_name: body.company_name.trim(),
          role: 'RECRUITER',
          status: 'PENDING',
        })
        .select(ACCOUNT_COLUMNS)
        .single(),
    );
  }

  async listRecruiters(query: {
    page?: number;
    pageSize?: number;
    status?: RecruiterAccountStatus;
    search?: string;
  }): Promise<Paginated<JobBoardAccount>> {
    const range = pageRange(query);
    let q = this.db
      .from('accounts')
      .select(ACCOUNT_COLUMNS, { count: 'exact' })
      .eq('role', 'RECRUITER')
      .order('created_at', { ascending: false })
      .range(range.from, range.to);
    if (query.status) q = q.eq('status', query.status);
    const search = query.search ? sanitizeSearch(query.search) : '';
    if (search) {
      q = q.or(
        `email.ilike.%${search}%,full_name.ilike.%${search}%,company_name.ilike.%${search}%`,
      );
    }
    return toPaginated(await q, range);
  }

  async setRecruiterStatus(id: string, status: RecruiterAccountStatus): Promise<JobBoardAccount> {
    const account = await this.findOne(id);
    if (account.role !== 'RECRUITER') {
      throw new BadRequestException('Only recruiter accounts can be moderated');
    }
    return unwrap(
      await this.db
        .from('accounts')
        .update({ status })
        .eq('id', id)
        .select(ACCOUNT_COLUMNS)
        .single(),
      NOT_FOUND,
    );
  }
}
