-- BlueTech Job Board (System A) schema for Supabase / PostgreSQL.
-- Run once in the SQL editor of System A's Supabase project. Safe to re-run.
-- Mirrors src/job-board/database.types.ts. Table names don't overlap with the
-- HRMS schema, so both can also live in one project.

create extension if not exists pgcrypto;

-- ---------- accounts (recruiters and admins; applicants never log in) ----------
create table if not exists public.accounts (
  id            uuid primary key default gen_random_uuid(),
  email         varchar not null unique check (email = lower(email)),
  password      varchar not null,                       -- bcrypt hash
  full_name     varchar not null,
  role          varchar not null default 'RECRUITER'
                  check (role in ('RECRUITER', 'JOB_BOARD_ADMIN')),
  company_name  varchar,
  status        varchar not null default 'PENDING'      -- recruiters wait for admin approval
                  check (status in ('PENDING', 'ACTIVE', 'SUSPENDED')),
  created_at    timestamptz not null default now()
);

-- ---------- jobs ----------
create table if not exists public.jobs (
  id                   uuid primary key default gen_random_uuid(),
  recruiter_id         uuid not null references public.accounts(id) on delete restrict,
  title                varchar not null,
  department           varchar not null,
  location             varchar not null,
  work_setup           varchar not null check (work_setup in ('On-site', 'Hybrid', 'Remote')),
  employment_type      varchar not null
                         check (employment_type in ('Full-time', 'Part-time', 'Contract', 'Internship')),
  description          text not null,
  requirements         text[] not null default '{}',
  salary_min           numeric(12,2) check (salary_min >= 0),
  salary_max           numeric(12,2) check (salary_max >= 0),
  screening_questions  jsonb not null default '[]'::jsonb,  -- ScreeningQuestion[]
  status               varchar not null default 'DRAFT'
                         check (status in ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED', 'CLOSED', 'REJECTED')),
  moderation_note      text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  published_at         timestamptz,
  closes_at            date,
  check (salary_min is null or salary_max is null or salary_max >= salary_min)
);
create index if not exists jobs_status_idx on public.jobs (status, published_at desc);
create index if not exists jobs_recruiter_idx on public.jobs (recruiter_id);

-- ---------- applications ----------
create table if not exists public.applications (
  id                    uuid primary key default gen_random_uuid(),
  job_id                uuid not null references public.jobs(id) on delete cascade,
  reference_code        varchar not null unique,
  -- sha256 of the token in the applicant's status link; the raw token is never stored.
  status_token_hash     varchar not null unique,
  full_name             varchar not null,
  email                 varchar not null check (email = lower(email)),
  contact_number        varchar,
  resume_path           varchar not null,                 -- object path in the "resumes" bucket
  answers               jsonb not null default '[]'::jsonb, -- ScreeningAnswer[]
  status                varchar not null default 'APPLIED'
                          check (status in ('APPLIED', 'SCREENING', 'INITIAL_INTERVIEW', 'TECHNICAL_EXAM',
                                            'FINAL_INTERVIEW', 'OFFER', 'RECOMMENDED_FOR_HIRE',
                                            'REJECTED', 'WITHDRAWN')),
  -- offer (null until extended)
  offer_basic_salary    numeric(12,2) check (offer_basic_salary >= 0),
  offer_allowance       numeric(12,2) check (offer_allowance >= 0),
  offer_start_date      date,
  offer_status          varchar check (offer_status in ('PENDING', 'ACCEPTED', 'DECLINED')),
  offer_extended_at     timestamptz,
  offer_responded_at    timestamptz,
  -- hand-off to System B (an outbox: a row is due while next_attempt_at <= now())
  hrms_sync_status      varchar not null default 'NOT_SENT'
                          check (hrms_sync_status in ('NOT_SENT', 'SENT', 'FAILED')),
  hrms_candidate_id     uuid,
  hrms_sync_attempts    integer not null default 0,
  hrms_last_error       text,
  hrms_last_attempt_at  timestamptz,
  hrms_next_attempt_at  timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (job_id, email)                                  -- one application per job per applicant
);
create index if not exists applications_job_status_idx on public.applications (job_id, status);
create index if not exists applications_hrms_due_idx on public.applications (hrms_next_attempt_at)
  where hrms_sync_status <> 'SENT' and hrms_next_attempt_at is not null;

-- ---------- stage history ----------
create table if not exists public.application_stage_changes (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.applications(id) on delete cascade,
  from_status     varchar,
  to_status       varchar not null,
  changed_by      uuid references public.accounts(id) on delete set null,  -- null = applicant/system
  note            text,
  changed_at      timestamptz not null default now()
);
create index if not exists stage_changes_application_idx
  on public.application_stage_changes (application_id, changed_at);

-- ---------- updated_at ----------
create or replace function public.jb_touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists jobs_touch_updated_at on public.jobs;
create trigger jobs_touch_updated_at before update on public.jobs
  for each row execute function public.jb_touch_updated_at();

drop trigger if exists applications_touch_updated_at on public.applications;
create trigger applications_touch_updated_at before update on public.applications
  for each row execute function public.jb_touch_updated_at();

-- First history entry for every new application.
create or replace function public.jb_log_application_received() returns trigger
language plpgsql as $$
begin
  insert into public.application_stage_changes (application_id, from_status, to_status)
  values (new.id, null, new.status);
  return new;
end $$;

drop trigger if exists applications_log_received on public.applications;
create trigger applications_log_received after insert on public.applications
  for each row execute function public.jb_log_application_received();

-- ---------- atomic stage transition ----------
-- Moves an application from p_from to p_to and records the history row in one
-- transaction. Returns no row if the application is no longer at p_from
-- (someone else moved it first). Entering RECOMMENDED_FOR_HIRE makes the
-- hand-off to System B due immediately. Passing p_offer_status records the
-- applicant's answer, and only succeeds while the offer is still PENDING.
create or replace function public.transition_application(
  p_application_id uuid,
  p_from           varchar,
  p_to             varchar,
  p_changed_by     uuid default null,
  p_note           text default null,
  p_offer_status   varchar default null
) returns setof public.applications
language plpgsql as $$
begin
  return query
    update public.applications
       set status               = p_to,
           offer_status         = coalesce(p_offer_status, offer_status),
           offer_responded_at   = case when p_offer_status is not null then now() else offer_responded_at end,
           hrms_next_attempt_at = case when p_to = 'RECOMMENDED_FOR_HIRE' then now() else hrms_next_attempt_at end
     where id = p_application_id
       and status = p_from
       and (p_offer_status is null or offer_status = 'PENDING')
    returning *;
  if not found then
    return;
  end if;
  insert into public.application_stage_changes (application_id, from_status, to_status, changed_by, note)
  values (p_application_id, p_from, p_to, p_changed_by, p_note);
end $$;

-- Only the backend (service role) may call it.
revoke execute on function public.transition_application(uuid, varchar, varchar, uuid, text, varchar)
  from public, anon, authenticated;
grant execute on function public.transition_application(uuid, varchar, varchar, uuid, text, varchar)
  to service_role;

-- ---------- resume storage (private bucket; backend hands out signed URLs) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do nothing;

-- ---------- RLS: backend uses the service-role key; nothing is readable with the anon key ----------
alter table public.accounts                  enable row level security;
alter table public.jobs                      enable row level security;
alter table public.applications              enable row level security;
alter table public.application_stage_changes enable row level security;

-- Bootstrap the first admin (or run `pnpm create-admin` in apps/system-a/backend):
--
--   insert into public.accounts (email, password, full_name, role, status)
--   values ('admin@jobboard.local', crypt('change-me-now', gen_salt('bf', 10)),
--           'Job Board Admin', 'JOB_BOARD_ADMIN', 'ACTIVE');
