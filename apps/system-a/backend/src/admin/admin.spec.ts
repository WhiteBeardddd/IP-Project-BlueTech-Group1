import { describe, expect, it } from 'vitest';
import type { ApplicationStatusLookup } from '@bluetech/shared';
import { compareStatus } from './admin.service.js';

const hrms = (status: ApplicationStatusLookup['status']): ApplicationStatusLookup => ({
  application_id: '6f1c2a40-0000-4000-8000-000000000001',
  reference_code: 'BT-7KQ2MX',
  status,
  status_label: status,
  offer_status: null,
  employee_id: null,
  updated_at: '2026-12-09T09:00:00Z',
});
const mirror = (status: string) => ({
  status,
  job_title: 'Software Development Intern',
  last_synced_at: '2026-12-08T09:00:00Z',
});

describe('compareStatus', () => {
  it('is in sync when the Job Board copy matches the HRMS', () => {
    const result = compareStatus('BT-7KQ2MX', mirror('SCREENING'), hrms('SCREENING'));
    expect(result.in_sync).toBe(true);
    expect(result.job_board).toMatchObject({ status: 'SCREENING', status_label: 'Screening' });
  });

  it('flags a Job Board copy that is behind the HRMS', () => {
    const result = compareStatus('BT-7KQ2MX', mirror('APPLIED'), hrms('INITIAL_INTERVIEW'));
    expect(result.in_sync).toBe(false);
    expect(result.job_board?.status_label).toBe('Applied');
    expect(result.hrms.status).toBe('INITIAL_INTERVIEW');
  });

  it('reports a missing Job Board copy as out of sync', () => {
    const result = compareStatus('BT-7KQ2MX', null, hrms('APPLIED'));
    expect(result.job_board).toBeNull();
    expect(result.in_sync).toBe(false);
  });
});
