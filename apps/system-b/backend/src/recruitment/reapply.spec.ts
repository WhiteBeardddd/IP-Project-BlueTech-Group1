import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ApplicationsService } from './applications.service.js';
import type { UploadedResume } from '../common/resume-file.js';

const file = { buffer: Buffer.from('%PDF-1.4\nTest'), mimetype: 'application/pdf', originalname: 'resume.pdf', size: 13 } as UploadedResume;
const body = { job_id: 'job-1', applicant_ref: 'account-1', full_name: 'Test Applicant', email: 'test@example.test', answers: '[]' };
function setup(status = 'WITHDRAWN', rpcResult: unknown = { data: [{ id: 'app-1' }], error: null }) {
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: 'app-1', status, resume_path: 'old.pdf', updated_at: '2026-12-01T00:00:00Z' }, error: null }) };
  const db = { from: vi.fn(() => query), rpc: vi.fn().mockResolvedValue(rpcResult) };
  const resumes = { upload: vi.fn().mockResolvedValue(undefined), remove: vi.fn().mockResolvedValue(undefined) };
  const views = { load: vi.fn().mockResolvedValue({ id: 'app-1', status: 'APPLIED' }) };
  const dispatcher = { kick: vi.fn() };
  const deps = [{ db }, resumes, { getOpenRow: vi.fn().mockResolvedValue({ id: 'job-1', title: 'Demo', screening_questions: [] }) }, views, dispatcher, {}, {}, {}, { log: vi.fn() }, {}];
  return { service: new ApplicationsService(...deps as unknown as ConstructorParameters<typeof ApplicationsService>), db, resumes, views, dispatcher };
}

describe('reapplying after withdrawal', () => {
  it('reopens the same record through the atomic database function and replaces its resume', async () => {
    const { service, db, resumes, dispatcher } = setup();
    await expect(service.submit(body, file)).resolves.toMatchObject({ id: 'app-1', status: 'APPLIED' });
    expect(db.rpc).toHaveBeenCalledWith('reapply_application', expect.objectContaining({ p_application_id: 'app-1', p_applicant_ref: 'account-1', p_expected_updated_at: '2026-12-01T00:00:00Z' }));
    expect(resumes.remove).toHaveBeenCalledExactlyOnceWith('old.pdf');
    expect(dispatcher.kick).toHaveBeenCalledOnce();
  });

  it.each(['APPLIED', 'SCREENING', 'OFFER', 'REJECTED', 'HIRED'])('blocks an existing %s application before uploading', async (status) => {
    const { service, resumes, db } = setup(status);
    await expect(service.submit(body, file)).rejects.toBeInstanceOf(ConflictException);
    expect(resumes.upload).not.toHaveBeenCalled();
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it('reports the three-submission limit and cleans up only the unsuccessful new upload', async () => {
    const { service, resumes } = setup('WITHDRAWN', { data: null, error: { code: '23514', message: 'You have reached the limit of 3 submissions for this job.' } });
    await expect(service.submit(body, file)).rejects.toBeInstanceOf(BadRequestException);
    expect(resumes.remove).toHaveBeenCalledExactlyOnceWith(resumes.upload.mock.calls[0][0]);
    expect(resumes.remove).not.toHaveBeenCalledWith('old.pdf');
  });

  it('rejects a concurrent or stale reapplication without replacing the existing resume', async () => {
    const { service, resumes } = setup('WITHDRAWN', { data: [], error: null });
    await expect(service.submit(body, file)).rejects.toBeInstanceOf(ConflictException);
    expect(resumes.remove).toHaveBeenCalledExactlyOnceWith(resumes.upload.mock.calls[0][0]);
  });

  it('keeps the saved resume when a later response lookup fails', async () => {
    const { service, resumes, views } = setup();
    views.load.mockRejectedValue(new Error('Read failed'));
    await expect(service.submit(body, file)).rejects.toThrow('Read failed');
    expect(resumes.remove).toHaveBeenCalledExactlyOnceWith('old.pdf');
  });
});
