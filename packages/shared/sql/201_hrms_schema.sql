-- BlueTech HRMS (System B) — everything lives in the `hrms` schema.
-- Only the HRMS backend reads or writes these tables. The Job Board never
-- touches them: it goes through the HRMS integration API instead.
--
-- Idempotent: safe on a fresh project and after 200_move_to_silo_schemas.sql.
-- Mirrors packages/shared/src/hrms/database.types.ts.

create extension if not exists pgcrypto;
create schema if not exists hrms;

-- =====================================================================
-- Core HR (users, employees, salaries, attendance, payroll)
-- =====================================================================

create table if not exists hrms.users (
  id          uuid primary key default gen_random_uuid(),
  email       varchar not null unique,
  password    varchar not null,                        -- bcrypt hash
  role        varchar not null default 'EMPLOYEE',
  created_at  timestamp not null default now()
);
alter table hrms.users add column if not exists role varchar not null default 'EMPLOYEE';
alter table hrms.users add column if not exists full_name varchar;
alter table hrms.users add column if not exists must_change_password boolean not null default false;
alter table hrms.users drop constraint if exists users_role_check;
alter table hrms.users add constraint users_role_check
  check (role in ('HRMS_ADMIN', 'HR_MANAGER', 'HR_STAFF', 'TALENT_ACQUISITION', 'EMPLOYEE'));
alter table hrms.users drop constraint if exists users_email_lowercase_check;
alter table hrms.users add constraint users_email_lowercase_check check (email = lower(email)) not valid;

create sequence if not exists hrms.employee_code_seq start 1;

create table if not exists hrms.employees (
  id                 uuid primary key default gen_random_uuid(),
  employee_id        varchar not null unique
                       default ('EMP-' || lpad(nextval('hrms.employee_code_seq')::text, 4, '0')),
  full_name          varchar not null,
  email              varchar not null unique,
  contact_number     varchar,
  position           varchar not null,
  department         varchar not null,
  date_hired         date not null default current_date,
  employment_status  varchar not null default 'Probationary',
  created_at         timestamp not null default now()
);
-- Replaced rather than created once: databases migrated from CubeTech carry an
-- older rule that rejects 'Probationary'. Keep in sync with EMPLOYMENT_STATUSES.
alter table hrms.employees drop constraint if exists employees_employment_status_check;
alter table hrms.employees add constraint employees_employment_status_check
  check (employment_status in ('Probationary','Regular','Contractual','Active','On Leave','Resigned','Terminated'));

create table if not exists hrms.salaries (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null unique references hrms.employees(id) on delete cascade,
  basic_salary  numeric(12,2) not null default 0 check (basic_salary >= 0),
  allowance     numeric(12,2) not null default 0 check (allowance >= 0),
  deductions    numeric(12,2) not null default 0 check (deductions >= 0),
  net_salary    numeric(12,2) generated always as ((basic_salary + allowance) - deductions) stored,
  updated_at    timestamp not null default now()
);

create table if not exists hrms.attendance (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references hrms.employees(id) on delete cascade,
  date         date not null default current_date,
  time_in      time,
  time_out     time,
  status       varchar not null check (status in ('Present','Late','Absent','On Leave')),
  created_at   timestamp not null default now(),
  unique (employee_id, date),
  check (time_out is null or time_in is null or time_out >= time_in)
);
create index if not exists attendance_date_idx on hrms.attendance (date);

create table if not exists hrms.payroll (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references hrms.employees(id) on delete cascade,
  basic_salary  numeric(12,2) not null check (basic_salary >= 0),
  allowance     numeric(12,2) not null default 0 check (allowance >= 0),
  deductions    numeric(12,2) not null default 0 check (deductions >= 0),
  net_salary    numeric(12,2) generated always as ((basic_salary + allowance) - deductions) stored,
  payroll_date  date not null,
  created_at    timestamp not null default now(),
  unique (employee_id, payroll_date)
);
create index if not exists payroll_date_idx on hrms.payroll (payroll_date);

create or replace function hrms.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists salaries_touch_updated_at on hrms.salaries;
create trigger salaries_touch_updated_at before update on hrms.salaries
  for each row execute function hrms.touch_updated_at();

-- =====================================================================
-- System configuration (HRMS Admin)
-- =====================================================================

create table if not exists hrms.company_settings (
  id                smallint primary key default 1 check (id = 1),   -- single row
  company_name      varchar not null default 'BlueTech',
  tagline           varchar not null default 'Good work moves us forward.',
  about             text,
  hr_contact_email  varchar,
  probation_months  smallint not null default 6 check (probation_months between 0 and 24),
  updated_at        timestamptz not null default now()
);
insert into hrms.company_settings (id) values (1) on conflict (id) do nothing;

create table if not exists hrms.departments (
  id           uuid primary key default gen_random_uuid(),
  name         varchar not null unique,
  description  text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);
-- Seed from existing employees plus a default set.
insert into hrms.departments (name)
select distinct department from hrms.employees where department is not null and department <> ''
on conflict (name) do nothing;
insert into hrms.departments (name)
values ('Engineering'), ('Finance'), ('HR'), ('Logistics'), ('Operations')
on conflict (name) do nothing;

-- =====================================================================
-- Recruitment (Talent Acquisition). The Job Board reads jobs and submits
-- applications through the integration API; it never sees these tables.
-- =====================================================================

create table if not exists hrms.jobs (
  id                   uuid primary key default gen_random_uuid(),
  title                varchar not null,
  department           varchar not null,
  location             varchar not null,
  work_setup           varchar not null check (work_setup in ('On-site', 'Hybrid', 'Remote')),
  employment_type      varchar not null
                         check (employment_type in ('Full-time', 'Part-time', 'Contract', 'Internship')),
  summary              varchar not null default '',
  description          text not null,
  responsibilities     text[] not null default '{}',
  requirements         text[] not null default '{}',
  salary_min           numeric(12,2) check (salary_min >= 0),
  salary_max           numeric(12,2) check (salary_max >= 0),
  openings             smallint not null default 1 check (openings >= 1),
  screening_questions  jsonb not null default '[]'::jsonb,   -- ScreeningQuestion[]
  status               varchar not null default 'DRAFT' check (status in ('DRAFT', 'OPEN', 'CLOSED')),
  created_by           uuid references hrms.users(id) on delete set null,
  published_at         timestamptz,
  closes_at            date,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (salary_min is null or salary_max is null or salary_max >= salary_min)
);
create index if not exists jobs_status_idx on hrms.jobs (status, published_at desc);

create table if not exists hrms.applications (
  id                   uuid primary key default gen_random_uuid(),
  job_id               uuid not null references hrms.jobs(id) on delete restrict,
  reference_code       varchar not null unique,
  applicant_ref        varchar not null,        -- Job Board account id (external, opaque here)
  full_name            varchar not null,
  email                varchar not null check (email = lower(email)),
  contact_number       varchar,
  resume_path          varchar not null,        -- object in the private "resumes" bucket
  cover_letter         text,
  answers              jsonb not null default '[]'::jsonb,
  status               varchar not null default 'APPLIED'
                         check (status in ('APPLIED', 'SCREENING', 'INITIAL_INTERVIEW', 'TECHNICAL_EXAM',
                                           'FINAL_INTERVIEW', 'OFFER', 'HIRED', 'REJECTED', 'WITHDRAWN')),
  rating               smallint check (rating between 1 and 5),
  -- next scheduled step shown to the applicant (interview / exam)
  next_step_at         timestamptz,
  next_step_location   varchar,
  -- offer
  offer_basic_salary   numeric(12,2) check (offer_basic_salary >= 0),
  offer_allowance      numeric(12,2) check (offer_allowance >= 0),
  offer_start_date     date,
  offer_status         varchar check (offer_status in ('PENDING', 'ACCEPTED', 'DECLINED')),
  offer_extended_at    timestamptz,
  offer_responded_at   timestamptz,
  -- set when hired
  employee_id          uuid references hrms.employees(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (job_id, applicant_ref)
);
create index if not exists applications_job_status_idx on hrms.applications (job_id, status);
create index if not exists applications_applicant_idx on hrms.applications (applicant_ref);

-- Stage history. visible_to_applicant=false keeps HR-only notes off the Job Board.
create table if not exists hrms.application_events (
  id                    uuid primary key default gen_random_uuid(),
  application_id        uuid not null references hrms.applications(id) on delete cascade,
  from_status           varchar,
  to_status             varchar not null,
  note                  text,
  visible_to_applicant  boolean not null default true,
  actor                 varchar not null default 'HR' check (actor in ('HR', 'APPLICANT', 'SYSTEM')),
  changed_by            uuid references hrms.users(id) on delete set null,
  created_at            timestamptz not null default now()
);
create index if not exists application_events_app_idx on hrms.application_events (application_id, created_at);

-- Private recruiter notes on a candidate.
create table if not exists hrms.application_notes (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references hrms.applications(id) on delete cascade,
  author_id       uuid references hrms.users(id) on delete set null,
  author_email    varchar,
  body            text not null,
  created_at      timestamptz not null default now()
);
create index if not exists application_notes_app_idx on hrms.application_notes (application_id, created_at);

-- =====================================================================
-- Onboarding (created when an applicant is hired)
-- =====================================================================

create table if not exists hrms.onboarding_tasks (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references hrms.employees(id) on delete cascade,
  title        varchar not null,
  category     varchar not null
                 check (category in ('Documents', 'Government IDs', 'Equipment', 'Accounts', 'Orientation')),
  sort_order   smallint not null default 0,
  due_date     date,
  done_at      timestamptz,
  done_by      uuid references hrms.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists onboarding_employee_idx on hrms.onboarding_tasks (employee_id, sort_order);

-- =====================================================================
-- Integration outbox (HRMS -> Job Board webhooks) and audit trail
-- =====================================================================

-- A row is due while status <> 'SENT' and next_attempt_at <= now(). The payload
-- is built at delivery time from the application's current state.
create table if not exists hrms.outbox (
  id               uuid primary key default gen_random_uuid(),
  event_type       varchar not null,
  application_id   uuid references hrms.applications(id) on delete cascade,
  data             jsonb not null default '{}'::jsonb,
  status           varchar not null default 'PENDING' check (status in ('PENDING', 'SENT', 'FAILED')),
  attempts         integer not null default 0,
  next_attempt_at  timestamptz default now(),
  last_error       text,
  created_at       timestamptz not null default now(),
  sent_at          timestamptz
);
create index if not exists outbox_due_idx on hrms.outbox (next_attempt_at) where status <> 'SENT';

create table if not exists hrms.activity_log (
  id           uuid primary key default gen_random_uuid(),
  actor_email  varchar,
  action       varchar not null,          -- e.g. 'employee.created', 'application.hired'
  summary      text not null,
  entity_id    uuid,
  created_at   timestamptz not null default now()
);
create index if not exists activity_log_created_idx on hrms.activity_log (created_at desc);

-- =====================================================================
-- Triggers and the atomic stage transition
-- =====================================================================

drop trigger if exists jobs_touch_updated_at on hrms.jobs;
create trigger jobs_touch_updated_at before update on hrms.jobs
  for each row execute function hrms.touch_updated_at();
drop trigger if exists applications_touch_updated_at on hrms.applications;
create trigger applications_touch_updated_at before update on hrms.applications
  for each row execute function hrms.touch_updated_at();

-- Moves an application from p_from to p_to, records the history row and queues
-- the Job Board webhook, all in one transaction. Returns no row when the
-- application is no longer at p_from (someone else moved it first).
create or replace function hrms.transition_application(
  p_application_id      uuid,
  p_from                varchar,
  p_to                  varchar,
  p_changed_by          uuid default null,
  p_actor               varchar default 'HR',
  p_note                text default null,
  p_visible             boolean default true,
  p_offer_status        varchar default null,
  p_next_step_at        timestamptz default null,
  p_next_step_location  varchar default null
) returns setof hrms.applications
language plpgsql as $$
begin
  return query
    update hrms.applications
       set status             = p_to,
           offer_status       = coalesce(p_offer_status, offer_status),
           offer_responded_at = case when p_offer_status is not null then now() else offer_responded_at end,
           next_step_at       = p_next_step_at,
           next_step_location = p_next_step_location
     where id = p_application_id
       and status = p_from
       and (p_offer_status is null or offer_status = 'PENDING')
    returning *;
  if not found then
    return;
  end if;

  insert into hrms.application_events
    (application_id, from_status, to_status, note, visible_to_applicant, actor, changed_by)
  values (p_application_id, p_from, p_to, p_note, p_visible, p_actor, p_changed_by);

  insert into hrms.outbox (event_type, application_id, data)
  values ('application.updated', p_application_id,
          jsonb_build_object('from', p_from, 'to', p_to,
                             'note', case when p_visible then p_note end));
end $$;

-- =====================================================================
-- Storage, privileges, RLS
-- =====================================================================

-- Resumes: private bucket owned by the HRMS; recruiters get short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do nothing;

-- Only the backend's service-role key may use this schema.
revoke all on schema hrms from public, anon, authenticated;
grant usage on schema hrms to service_role;
grant all on all tables in schema hrms to service_role;
grant all on all sequences in schema hrms to service_role;
grant execute on all functions in schema hrms to service_role;
alter default privileges in schema hrms grant all on tables to service_role;
alter default privileges in schema hrms grant all on sequences to service_role;
alter default privileges in schema hrms grant execute on functions to service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'hrms' loop
    execute format('alter table hrms.%I enable row level security', t);
  end loop;
end $$;

-- Let PostgREST pick up new tables/functions immediately.
notify pgrst, 'reload schema';

-- Bootstrap the first admin (or `pnpm --filter system-b-backend create-admin <email> <password>`):
--   insert into hrms.users (email, password, role, full_name)
--   values ('admin@bluetech.local', crypt('change-me-now', gen_salt('bf', 10)), 'HRMS_ADMIN', 'HRMS Admin');
