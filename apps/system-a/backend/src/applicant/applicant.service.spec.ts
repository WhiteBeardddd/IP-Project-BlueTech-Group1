import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ApplicantService } from './applicant.service.js';
import type { UploadedResume } from '../common/resume-file.js';

const file = { buffer: Buffer.from('%PDF-1.4\nTest'), mimetype: 'application/pdf', originalname: 'resume.pdf', size: 13 } as UploadedResume;
function setup() {
  const mirror = { upsert: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), single: vi.fn().mockResolvedValue({ data: { id: 'existing-mirror', status: 'APPLIED' }, error: null }) };
  const db = { from: vi.fn((table: string) => table === 'applications' ? mirror : { insert: vi.fn().mockResolvedValue({ error: null }) }) };
  const hrms = { postForm: vi.fn().mockResolvedValue({ id: 'same-hrms-application', reference_code: 'BT-ABCDEF', job: { id: 'job-1', title: 'Demo', department: 'Engineering' }, status: 'APPLIED', next_step_at: null }) };
  const account = { id: 'account-1', full_name: 'Demo Applicant', email: 'applicant@example.test', contact_number: null };
  const deps = [{ db }, { findOne: vi.fn().mockResolvedValue(account) }, hrms, { send: vi.fn() }, { get: vi.fn() }];
  return { service: new ApplicantService(...deps as unknown as ConstructorParameters<typeof ApplicantService>), mirror, hrms };
}

describe('job board reapplication', () => {
  it('lets the HRMS decide eligibility and updates the existing mirror instead of inserting a duplicate', async () => {
    const { service, mirror, hrms } = setup();
    await expect(service.apply('account-1', 'job-1', {}, file)).resolves.toMatchObject({ id: 'existing-mirror', mirror: { status: 'APPLIED' } });
    expect(hrms.postForm).toHaveBeenCalledOnce();
    expect(mirror.upsert).toHaveBeenCalledWith(expect.objectContaining({ applicant_id: 'account-1', hrms_application_id: 'same-hrms-application', status: 'APPLIED' }), { onConflict: 'hrms_application_id' });
  });

  it('preserves the withdrawn mirror when the HRMS rejects a fourth submission', async () => {
    const { service, mirror, hrms } = setup();
    hrms.postForm.mockRejectedValue(new BadRequestException('You have reached the limit of 3 submissions for this job.'));
    await expect(service.apply('account-1', 'job-1', {}, file)).rejects.toThrow(/limit of 3/);
    expect(mirror.upsert).not.toHaveBeenCalled();
  });
});
