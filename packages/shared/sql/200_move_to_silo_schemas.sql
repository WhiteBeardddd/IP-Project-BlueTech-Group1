-- ONE-TIME migration for a database set up with the old files (001/002/003 + 101),
-- where both systems shared the `public` schema. Skip this on a fresh project.
--
-- Run order on an existing project:  200 -> 201 -> 202.
-- Run order on a fresh project:            201 -> 202.
--
-- What it does:
--   * HRMS tables (users, employees, salaries, attendance, payroll) move to the
--     `hrms` schema WITH their data. Ids, EMP-#### numbering and logins keep working.
--   * public.candidates is dropped: recruitment now lives in hrms.applications.
--   * The Job Board's old recruiter tables are dropped (recruiting moved to the HRMS).
--     Job Board admin accounts are carried over to job_board.accounts as PORTAL_ADMIN.
--
-- Safe to re-run: every step checks whether it already happened.

create extension if not exists pgcrypto;
create schema if not exists hrms;
create schema if not exists job_board;

-- ---------- HRMS: move tables with their data ----------
do $$
declare t text;
begin
  foreach t in array array['users', 'employees', 'salaries', 'attendance', 'payroll'] loop
    if to_regclass('public.' || t) is not null and to_regclass('hrms.' || t) is null then
      execute format('alter table public.%I set schema hrms', t);
    end if;
  end loop;

  if to_regclass('public.employee_code_seq') is not null and to_regclass('hrms.employee_code_seq') is null then
    alter sequence public.employee_code_seq set schema hrms;
  end if;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'touch_updated_at')
     and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                     where n.nspname = 'hrms' and p.proname = 'touch_updated_at') then
    alter function public.touch_updated_at() set schema hrms;
  end if;
end $$;

-- The "Recommended for Hire" inbox is replaced by hrms.applications.
drop table if exists public.candidates;

-- ---------- Job Board: keep admins, drop the recruiter-era tables ----------
create table if not exists job_board.accounts (
  id             uuid primary key default gen_random_uuid(),
  email          varchar not null unique check (email = lower(email)),
  password       varchar not null,
  full_name      varchar not null,
  role           varchar not null default 'APPLICANT' check (role in ('APPLICANT', 'PORTAL_ADMIN')),
  status         varchar not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED')),
  contact_number varchar,
  headline       varchar,
  location       varchar,
  created_at     timestamptz not null default now(),
  last_login_at  timestamptz
);

do $$
begin
  if to_regclass('public.accounts') is not null then
    insert into job_board.accounts (id, email, password, full_name, role, status, created_at)
    select id, email, password, full_name, 'PORTAL_ADMIN', 'ACTIVE', created_at
      from public.accounts
     where role = 'JOB_BOARD_ADMIN'
    on conflict (email) do nothing;
  end if;
end $$;

drop function if exists public.transition_application(uuid, varchar, varchar, uuid, text, varchar);
drop table if exists public.application_stage_changes;
drop table if exists public.applications;
drop table if exists public.jobs;
drop table if exists public.accounts;
drop function if exists public.jb_touch_updated_at() cascade;
drop function if exists public.jb_log_application_received() cascade;
