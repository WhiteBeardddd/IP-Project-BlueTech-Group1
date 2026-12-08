import { BadRequestException, ConflictException, ForbiddenException, InternalServerErrorException, NotFoundException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountsService } from './accounts.service.js';
import { AuthService } from '../auth/auth.service.js';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards.js';
import { ApplicantController } from '../applicant/applicant.controller.js';
import type { SupabaseService } from '../supabase/supabase.service.js';

// Queue PostgREST responses, keeping the real password checks and authentication guards.
function setup(responses: { data: unknown; error: unknown }[]) {
  const queries: Record<string, ReturnType<typeof vi.fn>>[] = [];
  const db = { from: vi.fn(() => {
    const response = responses.shift();
    if (!response) throw new Error('Unexpected database query');
    const q: Record<string, ReturnType<typeof vi.fn>> = {};
    for (const method of ['select', 'eq', 'is', 'update', 'insert', 'order', 'range']) q[method] = vi.fn(() => q);
    q.single = vi.fn(async () => response);
    q.maybeSingle = vi.fn(async () => response);
    queries.push(q);
    return q;
  }) };
  return { accounts: new AccountsService({ db } as unknown as SupabaseService), db, queries };
}

const password = 'Applicant-test-password';
let row: Record<string, unknown>;
beforeEach(async () => {
  row = { id: 'old-account', email: 'applicant@example.test', role: 'APPLICANT', status: 'ACTIVE', archived_at: null, password: await bcrypt.hash(password, 4) };
});

describe('applicant account archival', () => {
  it('requires the current password and leaves all records unchanged on failure', async () => {
    const { accounts, queries, db } = setup([{ data: row, error: null }]);
    await expect(accounts.archiveApplicant('old-account', 'wrong')).rejects.toBeInstanceOf(BadRequestException);
    expect(db.from).toHaveBeenCalledTimes(1);
    expect(queries[0].update).not.toHaveBeenCalled();
  });

  it('archives only the caller, replaces their password and keeps linked history', async () => {
    const { accounts, queries, db } = setup([{ data: row, error: null }, { data: { id: row.id }, error: null }]);
    await accounts.archiveApplicant('old-account', password);
    expect(db.from.mock.calls).toEqual([['accounts'], ['accounts']]);
    expect(queries[0].eq).toHaveBeenCalledWith('id', 'old-account');
    expect(queries[1].eq).toHaveBeenCalledWith('id', 'old-account');
    expect(queries[1].eq).toHaveBeenCalledWith('role', 'APPLICANT');
    expect(queries[1].is).toHaveBeenCalledWith('archived_at', null);
    const patch = queries[1].update.mock.calls[0][0];
    expect(patch.status).toBe('SUSPENDED');
    expect(Number.isNaN(Date.parse(patch.archived_at))).toBe(false);
    expect(await bcrypt.compare(password, patch.password)).toBe(false);
  });

  it('rejects portal admins even when their password is correct', async () => {
    const { accounts, db } = setup([{ data: { ...row, role: 'PORTAL_ADMIN' }, error: null }]);
    await expect(accounts.archiveApplicant('old-account', password)).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.from).toHaveBeenCalledTimes(1);
  });

  it('reports a failed archive instead of pretending it succeeded', async () => {
    const { accounts } = setup([{ data: row, error: null }, { data: null, error: { code: 'XX000', message: 'write failed' } }]);
    await expect(accounts.archiveApplicant('old-account', password)).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  it('excludes archived accounts from email lookup so the new live account is selected', async () => {
    const fresh = { ...row, id: 'new-account' };
    const { accounts, queries } = setup([{ data: fresh, error: null }]);
    await expect(accounts.findCredentials('APPLICANT@EXAMPLE.TEST')).resolves.toEqual(fresh);
    expect(queries[0].eq).toHaveBeenCalledWith('email', 'applicant@example.test');
    expect(queries[0].is).toHaveBeenCalledWith('archived_at', null);
  });

  it('registers a fresh account without restoring archived records', async () => {
    const fresh = { ...row, id: 'new-account', password: undefined };
    const { accounts, queries, db } = setup([{ data: fresh, error: null }]);
    await expect(accounts.registerApplicant({ email: 'APPLICANT@EXAMPLE.TEST', password, full_name: 'New applicant' })).resolves.toMatchObject({ id: 'new-account' });
    expect(db.from).toHaveBeenCalledTimes(1);
    expect(queries[0].insert.mock.calls[0][0]).toMatchObject({ email: 'applicant@example.test', role: 'APPLICANT', status: 'ACTIVE' });
    expect(queries[0].insert.mock.calls[0][0]).not.toHaveProperty('id');
  });

  it('still rejects an email already used by a live account', async () => {
    const { accounts } = setup([{ data: null, error: { code: '23505' } }]);
    await expect(accounts.registerApplicant({ email: String(row.email), password, full_name: 'Duplicate' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('prevents a portal admin from reactivating an archived account', async () => {
    const { accounts, queries, db } = setup([{ data: null, error: null }]);
    await expect(accounts.setStatus('old-account', 'ACTIVE', 'admin')).rejects.toBeInstanceOf(NotFoundException);
    expect(queries[0].is).toHaveBeenCalledWith('archived_at', null);
    expect(db.from).toHaveBeenCalledTimes(1);
  });

  it('rejects login when email belongs only to an archived account', async () => {
    const { accounts } = setup([{ data: null, error: null }]);
    const auth = new AuthService(accounts, new JwtService(), {} as ConfigService);
    await expect(auth.login({ email: String(row.email), password })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an old valid token immediately, without switching to the new account with the same email', async () => {
    const { accounts, queries } = setup([{ data: null, error: null }]);
    const jwt = new JwtService({ secret: 'unit-test-secret-with-at-least-32-characters' });
    const token = await jwt.signAsync({ sub: 'old-account', email: row.email, role: 'APPLICANT' });
    const context = {
      getHandler: () => ApplicantController.prototype.deleteAccount,
      getClass: () => ApplicantController,
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: `Bearer ${token}` } }) }),
    } as unknown as ExecutionContext;
    await expect(new JwtAuthGuard(new Reflector(), jwt, accounts).canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(queries[0].eq).toHaveBeenCalledWith('id', 'old-account');
    expect(queries[0].is).toHaveBeenCalledWith('archived_at', null);
  });

  it('protects the HTTP delete endpoint with the applicant role', () => {
    const context = {
      getHandler: () => ApplicantController.prototype.deleteAccount,
      getClass: () => ApplicantController,
      switchToHttp: () => ({ getRequest: () => ({ user: { id: 'admin', role: 'PORTAL_ADMIN' } }) }),
    } as unknown as ExecutionContext;
    expect(() => new RolesGuard(new Reflector()).canActivate(context)).toThrow(ForbiddenException);
  });
});
