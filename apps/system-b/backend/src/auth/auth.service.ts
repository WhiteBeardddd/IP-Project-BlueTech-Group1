import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { HrmsJwtPayload, HrmsSession, LoginResponse } from '@bluetech/shared';
import { EmployeesService } from '../employees/employees.service.js';
import { UsersService } from '../users/users.service.js';
import type { ChangePasswordBody, LoginBody } from './auth.dto.js';
import type { AuthUser } from './auth.types.js';

export const DEFAULT_JWT_EXPIRES_IN_SECONDS = 8 * 60 * 60;

/** Compared against when the email is unknown, so response time doesn't reveal which emails exist. */
let dummyHash: string | undefined;

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly employees: EmployeesService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(body: LoginBody): Promise<LoginResponse> {
    const user = await this.users.findCredentials(body.email);
    dummyHash ??= await bcrypt.hash('not-a-real-password', 10);
    const valid = await bcrypt.compare(body.password, user?.password ?? dummyHash);
    if (!user || !valid) throw new UnauthorizedException('Invalid email or password');

    const payload: HrmsJwtPayload = { sub: user.id, email: user.email, role: user.role };
    return {
      access_token: await this.jwt.signAsync(payload),
      token_type: 'Bearer',
      expires_in: this.expiresIn(),
      session: await this.sessionFor(user.id),
    };
  }

  /** Re-reads the user, so a deleted account or changed role shows up here immediately. */
  async me(caller: AuthUser): Promise<HrmsSession> {
    return this.sessionFor(caller.id);
  }

  async changePassword(caller: AuthUser, body: ChangePasswordBody): Promise<HrmsSession> {
    await this.users.changePassword(caller.id, body.current_password, body.new_password);
    return this.sessionFor(caller.id);
  }

  private async sessionFor(userId: string): Promise<HrmsSession> {
    const user = await this.users.findOne(userId).catch((err: unknown) => {
      if (err instanceof NotFoundException) {
        throw new UnauthorizedException('Account no longer exists');
      }
      throw err;
    });
    const employee = await this.employees.findSummaryByEmail(user.email);
    return { user, role: user.role, employee };
  }

  private expiresIn(): number {
    return Number(this.config.get('JWT_EXPIRES_IN_SECONDS') ?? DEFAULT_JWT_EXPIRES_IN_SECONDS);
  }
}
