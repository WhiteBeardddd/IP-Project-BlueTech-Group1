import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { JobBoardAccount, JobBoardJwtPayload, JobBoardLoginResponse } from '@bluetech/shared';
import { AccountsService } from '../accounts/accounts.service.js';
import type { LoginBody, RegisterApplicantBody } from './auth.dto.js';

export const DEFAULT_JWT_EXPIRES_IN_SECONDS = 8 * 60 * 60;

/** Compared against when the email is unknown, so timing doesn't reveal which emails exist. */
let dummyHash: string | undefined;

@Injectable()
export class AuthService {
  constructor(
    private readonly accounts: AccountsService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(body: LoginBody): Promise<JobBoardLoginResponse> {
    const row = await this.accounts.findCredentials(body.email);
    dummyHash ??= await bcrypt.hash('not-a-real-password', 10);
    const valid = await bcrypt.compare(body.password, row?.password ?? dummyHash);
    if (!row || !valid) throw new UnauthorizedException('Invalid email or password');
    // Status is only revealed after the password checks out.
    if (row.status === 'SUSPENDED') throw new ForbiddenException('Your account has been suspended');

    await this.accounts.touchLogin(row.id);
    const { password: _password, ...account } = row;
    return this.issue(account);
  }

  /** Applicants sign themselves up and are signed in straight away. */
  async register(body: RegisterApplicantBody): Promise<JobBoardLoginResponse> {
    const account = await this.accounts.registerApplicant(body);
    await this.accounts.touchLogin(account.id);
    return this.issue(account);
  }

  me(accountId: string): Promise<JobBoardAccount> {
    return this.accounts.findOne(accountId);
  }

  private async issue(account: JobBoardAccount): Promise<JobBoardLoginResponse> {
    const payload: JobBoardJwtPayload = { sub: account.id, email: account.email, role: account.role };
    return {
      access_token: await this.jwt.signAsync(payload),
      token_type: 'Bearer',
      expires_in: Number(this.config.get('JWT_EXPIRES_IN_SECONDS') ?? DEFAULT_JWT_EXPIRES_IN_SECONDS),
      account,
    };
  }
}
