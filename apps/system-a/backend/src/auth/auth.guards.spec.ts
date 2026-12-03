import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { AccountsService } from '../accounts/accounts.service.js';
import { IS_PUBLIC_KEY, ROLES_KEY } from './auth.decorators.js';
import { JwtAuthGuard, RolesGuard } from './auth.guards.js';
import { AuthService } from './auth.service.js';

const jwt = new JwtService({ secret: 'job-board-test-secret-0123456789abcdef' });
const account = (overrides: Record<string, unknown> = {}) => ({
  id: 'rec-1',
  email: 'rita@acme.test',
  full_name: 'Rita',
  role: 'RECRUITER',
  company_name: 'Acme',
  status: 'ACTIVE',
  created_at: '',
  ...overrides,
});

function contextFor(req: Record<string, unknown>, meta: Record<string, unknown> = {}) {
  const handler = () => undefined;
  for (const [k, v] of Object.entries(meta)) Reflect.defineMetadata(k, v, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const guardWith = (found: unknown) =>
    new JwtAuthGuard(new Reflector(), jwt, {
      findOne: vi.fn().mockImplementation(() =>
        found instanceof Error ? Promise.reject(found) : Promise.resolve(found),
      ),
    } as unknown as AccountsService);
  const bearer = async () => ({
    headers: {
      authorization: `Bearer ${await jwt.signAsync({ sub: 'rec-1', email: 'x', role: 'RECRUITER' })}`,
    },
  });

  it('lets public routes through', async () => {
    const ctx = contextFor({ headers: {} }, { [IS_PUBLIC_KEY]: true });
    await expect(guardWith(account()).canActivate(ctx)).resolves.toBe(true);
  });

  it('attaches the account with its current role', async () => {
    const req: Record<string, unknown> = await bearer();
    await guardWith(account({ role: 'JOB_BOARD_ADMIN' })).canActivate(contextFor(req));
    // Role comes from the database, not the (possibly stale) token.
    expect(req.user).toEqual({ id: 'rec-1', email: 'rita@acme.test', role: 'JOB_BOARD_ADMIN' });
  });

  it('locks out a suspended recruiter even with a valid token', async () => {
    await expect(
      guardWith(account({ status: 'SUSPENDED' })).canActivate(contextFor(await bearer())),
    ).rejects.toThrow(/suspended/);
  });

  it('rejects pending accounts', async () => {
    await expect(
      guardWith(account({ status: 'PENDING' })).canActivate(contextFor(await bearer())),
    ).rejects.toThrow(/awaiting admin approval/);
  });

  it('401s for a deleted account or a missing token', async () => {
    await expect(
      guardWith(new NotFoundException()).canActivate(contextFor(await bearer())),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(guardWith(account()).canActivate(contextFor({ headers: {} }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());
  const check = (role: string, roles?: string[]) =>
    guard.canActivate(contextFor({ user: { id: 'x', email: 'x', role } }, { [ROLES_KEY]: roles }));

  it('allows matching roles and unrestricted routes', () => {
    expect(check('RECRUITER', ['RECRUITER'])).toBe(true);
    expect(check('JOB_BOARD_ADMIN', undefined)).toBe(true);
  });

  it('forbids other roles', () => {
    expect(() => check('RECRUITER', ['JOB_BOARD_ADMIN'])).toThrow(ForbiddenException);
    expect(() => check('JOB_BOARD_ADMIN', ['RECRUITER'])).toThrow(ForbiddenException);
  });
});

describe('AuthService.login', () => {
  const serviceWith = async (stored: Record<string, unknown> | null) =>
    new AuthService(
      { findCredentials: vi.fn().mockResolvedValue(stored) } as unknown as AccountsService,
      jwt,
      new ConfigService({}),
    );
  const withPassword = async (overrides: Record<string, unknown> = {}) =>
    account({ password: await bcrypt.hash('correct-horse', 4), ...overrides });

  it('returns a token and the account without its password hash', async () => {
    const service = await serviceWith(await withPassword());
    const res = await service.login({ email: 'rita@acme.test', password: 'correct-horse' });
    expect(await jwt.verifyAsync(res.access_token)).toMatchObject({ sub: 'rec-1', role: 'RECRUITER' });
    expect(res.account).not.toHaveProperty('password');
  });

  it('only reveals a pending status once the password is right', async () => {
    const service = await serviceWith(await withPassword({ status: 'PENDING' }));
    await expect(service.login({ email: 'rita@acme.test', password: 'wrong' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      service.login({ email: 'rita@acme.test', password: 'correct-horse' }),
    ).rejects.toThrow(/awaiting admin approval/);
  });
});
