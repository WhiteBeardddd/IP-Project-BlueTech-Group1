import { Injectable, NotFoundException } from '@nestjs/common';
import {
  APPLICANT_STATUS_COPY,
  type ApplicantApplicationView,
  type ApplicationEventsRow,
  type ApplicationsRow,
  type JobsRow,
} from '@bluetech/shared';
import { SupabaseService } from '../supabase/supabase.service.js';
import { toHttpException } from '../supabase/supabase-error.js';

type JobPart = Pick<JobsRow, 'id' | 'title' | 'department' | 'location'>;

/**
 * Builds the applicant-safe view of an application: what the Job Board may
 * show. Ratings, internal notes and hidden events never leave the HRMS.
 */
@Injectable()
export class ApplicantViewService {
  constructor(private readonly supabase: SupabaseService) {}

  async load(applicationId: string, applicantRef?: string): Promise<ApplicantApplicationView> {
    let q = this.supabase.db
      .from('applications')
      .select('*, job:jobs(id, title, department, location)')
      .eq('id', applicationId);
    if (applicantRef !== undefined) q = q.eq('applicant_ref', applicantRef);
    const res = await q.maybeSingle();
    if (res.error) throw toHttpException(res.error);
    // Same 404 whether it doesn't exist or belongs to someone else.
    if (!res.data) throw new NotFoundException('Application not found');
    const { job, ...row } = res.data as unknown as ApplicationsRow & { job: JobPart | null };

    const events = await this.supabase.db
      .from('application_events')
      .select('*')
      .eq('application_id', applicationId)
      .eq('visible_to_applicant', true)
      .order('created_at', { ascending: true });
    if (events.error) throw toHttpException(events.error);
    return toApplicantView(row, job, events.data);
  }
}

export function toApplicantView(
  row: ApplicationsRow,
  job: JobPart | null,
  events: ApplicationEventsRow[],
): ApplicantApplicationView {
  const copy = APPLICANT_STATUS_COPY[row.status];
  return {
    id: row.id,
    reference_code: row.reference_code,
    applicant_ref: row.applicant_ref,
    job: {
      id: job?.id ?? row.job_id,
      title: job?.title ?? 'Position',
      department: job?.department ?? '',
      location: job?.location ?? '',
    },
    status: row.status,
    status_label: copy.label,
    status_detail: copy.detail,
    next_step_at: row.next_step_at,
    next_step_location: row.next_step_location,
    offer:
      row.offer_status && row.offer_basic_salary !== null
        ? {
            basic_salary: row.offer_basic_salary,
            allowance: row.offer_allowance ?? 0,
            start_date: row.offer_start_date,
            status: row.offer_status,
            extended_at: row.offer_extended_at,
            responded_at: row.offer_responded_at,
          }
        : null,
    answers: row.answers,
    timeline: events.map((e) => ({
      status: e.to_status,
      label: APPLICANT_STATUS_COPY[e.to_status]?.label ?? e.to_status,
      note: e.note,
      at: e.created_at,
    })),
    submitted_at: row.created_at,
    updated_at: row.updated_at,
  };
}
