-- BlueTech Job Board (System A) — everything lives in the `job_board` schema.
-- The Job Board owns applicant accounts and its own view of their applications.
-- Jobs and the real application records belong to the HRMS: the Job Board
-- fetches them over the integration API and receives updates by webhook.
--
-- Idempotent. Mirrors packages/shared/src/job-board/database.types.ts.

create extension if not exists pgcrypto;
create schema if not exists job_board;

-- ---------- accounts: applicants and portal admins ----------
create table if not exists job_board.accounts (
  id             uuid primary key default gen_random_uuid(),
  email          varchar not null unique check (email = lower(email)),
  password       varchar not null,                         -- bcrypt hash
  full_name      varchar not null,
  role           varchar not null default 'APPLICANT' check (role in ('APPLICANT', 'PORTAL_ADMIN')),
  status         varchar not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED')),
  contact_number varchar,
  headline       varchar,
  location       varchar,
  created_at     timestamptz not null default now(),
  last_login_at  timestamptz
);

-- ---------- applications: local mirror of the HRMS record ----------
-- Written when the applicant applies (from the HRMS response) and kept current
-- by HRMS webhooks. The HRMS stays the source of truth.
create table if not exists job_board.applications (
  id                   uuid primary key default gen_random_uuid(),
  applicant_id         uuid not null references job_board.accounts(id) on delete cascade,
  hrms_application_id  uuid not null unique,
  job_id               uuid not null,                       -- HRMS job id
  job_title            varchar not null,
  department           varchar not null default '',
  reference_code       varchar not null,
  status               varchar not null,
  next_step_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  last_synced_at       timestamptz not null default now(),
  unique (applicant_id, job_id)
);
create index if not exists jb_applications_applicant_idx on job_board.applications (applicant_id, updated_at desc);

-- ---------- notifications shown in the applicant's inbox ----------
create table if not exists job_board.notifications (
  id              uuid primary key default gen_random_uuid(),
  applicant_id    uuid not null references job_board.accounts(id) on delete cascade,
  application_id  uuid references job_board.applications(id) on delete cascade,
  title           varchar not null,
  body            text not null default '',
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index if not exists jb_notifications_applicant_idx on job_board.notifications (applicant_id, created_at desc);

-- ---------- portal content managed by the portal admin ----------
create table if not exists job_board.portal_settings (
  id                smallint primary key default 1 check (id = 1),
  hero_title        varchar not null default 'Good work moves us forward.',
  hero_subtitle     text not null default 'Bring your perspective. Build practical solutions. Find a place where your work makes a difference to the people around you.',
  announcement      text,
  featured_job_ids  uuid[] not null default '{}',
  updated_at        timestamptz not null default now()
);
insert into job_board.portal_settings (id) values (1) on conflict (id) do nothing;

-- ---------- integration monitor ----------
-- One row per call to/from another system (HRMS REST calls, HRMS webhooks received, emails).
create table if not exists job_board.integration_log (
  id           uuid primary key default gen_random_uuid(),
  direction    varchar not null check (direction in ('OUTBOUND', 'INBOUND')),
  target       varchar not null,          -- 'HRMS', 'BREVO'
  method       varchar not null,
  path         varchar not null,
  status_code  integer,
  ok           boolean not null,
  duration_ms  integer,
  error        text,
  created_at   timestamptz not null default now()
);
create index if not exists jb_integration_log_created_idx on job_board.integration_log (created_at desc);

-- Webhooks are applied at most once: event_id is the HRMS outbox id.
create table if not exists job_board.webhook_inbox (
  event_id      uuid primary key,
  event_type    varchar not null,
  payload       jsonb not null,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  error         text
);

-- ---------- triggers ----------
create or replace function job_board.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists applications_touch_updated_at on job_board.applications;
create trigger applications_touch_updated_at before update on job_board.applications
  for each row execute function job_board.touch_updated_at();

-- ---------- privileges and RLS: only the Job Board backend (service role) ----------
revoke all on schema job_board from public, anon, authenticated;
grant usage on schema job_board to service_role;
grant all on all tables in schema job_board to service_role;
grant all on all sequences in schema job_board to service_role;
grant execute on all functions in schema job_board to service_role;
alter default privileges in schema job_board grant all on tables to service_role;
alter default privileges in schema job_board grant all on sequences to service_role;
alter default privileges in schema job_board grant execute on functions to service_role;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'job_board' loop
    execute format('alter table job_board.%I enable row level security', t);
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Bootstrap the first portal admin (or `pnpm --filter system-a-backend create-admin <email> <password>`):
--   insert into job_board.accounts (email, password, full_name, role)
--   values ('admin@jobboard.local', crypt('change-me-now', gen_salt('bf', 10)), 'Portal Admin', 'PORTAL_ADMIN');
