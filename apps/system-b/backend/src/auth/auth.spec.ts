import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import type { HrmsRole } from '@bluetech/shared';
import type { EmployeesService } from '../employees/employees.service.js';
import type { UsersService } from '../users/users.service.js';
import { IS_PUBLIC_KEY, PERMISSION_KEY } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PermissionGuard } from './permission.guard.js';

const jwt = new JwtService({ secret: 'test-secret-that-is-long-enough-123456' });

function contextFor(req: Record<string, unknown>, meta: Record<string, unknown> = {}) {
  const handler = () => undefined;
  for (const [key, value] of Object.entries(meta)) Reflect.defineMetadata(key, value, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const guard = new JwtAuthGuard(new Reflector(), jwt);
  const bearer = (token: string) => ({ headers: { authorization: `Bearer ${token}` } });

  it('lets @Public() routes through without a token', async () => {
    await expect(guard.canActivate(contextFor({ headers: {} }, { [IS_PUBLIC_KEY]: true })))
      .resolves.toBe(true);
  });

  it('rejects a missing token', async () => {
    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a token signed with another secret', async () => {
    const forged = await new JwtService({ secret: 'some-other-secret-0000000000000000' }).signAsync(
      { sub: 'u1', email: 'a@b.co', role: 'HRMS_ADMIN' },
    );
    await expect(guard.canActivate(contextFor(bearer(forged)))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an unknown role claim', async () => {
    const token = await jwt.signAsync({ sub: 'u1', email: 'a@b.co', role: 'SUPERUSER' });
    await expect(guard.canActivate(contextFor(bearer(token)))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('attaches the user for a valid token', async () => {
    const token = await jwt.signAsync({ sub: 'u1', email: 'a@b.co', role: 'HR_STAFF' });
    const req: Record<string, unknown> = bearer(token);
    await expect(guard.canActivate(contextFor(req))).resolves.toBe(true);
    expect(req.user).toEqual({ id: 'u1', email: 'a@b.co', role: 'HR_STAFF' });
  });
});

describe('PermissionGuard', () => {
  const guard = new PermissionGuard(new Reflector());
  const check = (role: HrmsRole, permission?: string) =>
    guard.canActivate(
      contextFor({ user: { id: 'u1', email: 'a@b.co', role } }, { [PERMISSION_KEY]: permission }),
    );

  it.each([
    ['HR_MANAGER', 'hireApplicants'],
    ['TALENT_ACQUISITION', 'manageApplicants'],
    ['TALENT_ACQUISITION', 'manageJobs'],
    ['HR_STAFF', 'editHrRecords'],
    ['HRMS_ADMIN', 'manageUsers'],
    ['EMPLOYEE', 'selfService'],
    ['EMPLOYEE', undefined],
  ] as const)('allows %s for %s', (role, permission) => {
    expect(check(role, permission)).toBe(true);
  });

  it.each([
    ['HR_STAFF', 'manageApplicants'],
    ['TALENT_ACQUISITION', 'hireApplicants'],
    ['TALENT_ACQUISITION', 'viewHrRecords'],
    ['HR_STAFF', 'deleteHrRecords'],
    ['HR_MANAGER', 'manageUsers'],
    ['EMPLOYEE', 'viewHrRecords'],
  ] as const)('forbids %s from %s', (role, permission) => {
    expect(() => check(role, permission)).toThrow(ForbiddenException);
  });
});

describe('AuthService.login', () => {
  const user = { id: 'u1', email: 'hr@bluetech.local', role: 'HR_STAFF' as const, created_at: '' };
  const makeService = async (stored: { password: string } | null) => {
    const users = {
      findCredentials: vi.fn().mockResolvedValue(stored && { ...user, ...stored }),
      findOne: vi.fn().mockResolvedValue(user),
    };
    const employees = { findSummaryByEmail: vi.fn().mockResolvedValue(null) };
    return new AuthService(
      users as unknown as UsersService,
      employees as unknown as EmployeesService,
      jwt,
      new ConfigService({}),
    );
  };

  it('returns a token carrying the role, plus the session', async () => {
    const service = await makeService({ password: await bcrypt.hash('correct-horse', 4) });
    const res = await service.login({ email: user.email, password: 'correct-horse' });
    const claims = await jwt.verifyAsync(res.access_token);
    expect(claims).toMatchObject({ sub: 'u1', role: 'HR_STAFF' });
    expect(res.session).toEqual({ user, role: 'HR_STAFF', employee: null });
    expect(res.session.user).not.toHaveProperty('password');
  });

  it('rejects a wrong password', async () => {
    const service = await makeService({ password: await bcrypt.hash('correct-horse', 4) });
    await expect(service.login({ email: user.email, password: 'nope' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an unknown email with the same error', async () => {
    const service = await makeService(null);
    await expect(service.login({ email: 'x@y.co', password: 'whatever' })).rejects.toThrow(
      'Invalid email or password',
    );
  });
});
