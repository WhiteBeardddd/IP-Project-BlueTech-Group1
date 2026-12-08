-- BlueTech HRMS (System B) schema for Supabase / PostgreSQL.
-- Run once in the Supabase SQL editor. Mirrors src/hrms/database.types.ts.
-- Base tables: users, employees, salaries, attendance, payroll.
-- Addition: candidates (inbox for "Recommended for Hire" hand-offs from the Job Board).

create extension if not exists pgcrypto;

-- ---------- users ----------
create table if not exists public.users (
  id          uuid primary key default gen_random_uuid(),
  email       varchar not null unique,
  password    varchar not null,              -- bcrypt hash, never plain text
  created_at  timestamp not null default now()
);

-- ---------- employees ----------
create sequence if not exists public.employee_code_seq start 1;

create table if not exists public.employees (
  id                 uuid primary key default gen_random_uuid(),
  employee_id        varchar not null unique
                       default ('EMP-' || lpad(nextval('public.employee_code_seq')::text, 4, '0')),
  full_name          varchar not null,
  email              varchar not null unique,
  contact_number     varchar,
  position           varchar not null,
  department         varchar not null,
  date_hired         date not null default current_date,
  employment_status  varchar not null default 'Probationary'
                       check (employment_status in ('Probationary','Regular','Contractual','Resigned','Terminated')),
  created_at         timestamp not null default now()
);

-- ---------- salaries (one current row per employee) ----------
create table if not exists public.salaries (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null unique references public.employees(id) on delete cascade,
  basic_salary  numeric(12,2) not null default 0 check (basic_salary >= 0),
  allowance     numeric(12,2) not null default 0 check (allowance >= 0),
  deductions    numeric(12,2) not null default 0 check (deductions >= 0),
  net_salary    numeric(12,2) generated always as ((basic_salary + allowance) - deductions) stored,
  updated_at    timestamp not null default now()
);

-- ---------- attendance ----------
create table if not exists public.attendance (
  id           uuid primary key default gen_random_uuid(),
  employee_id  uuid not null references public.employees(id) on delete cascade,
  date         date not null default current_date,
  time_in      time,
  time_out     time,
  status       varchar not null check (status in ('Present','Late','Absent','On Leave')),
  created_at   timestamp not null default now(),
  unique (employee_id, date),
  check (time_out is null or time_in is null or time_out >= time_in)
);
create index if not exists attendance_date_idx on public.attendance (date);

-- ---------- payroll (snapshot per pay date) ----------
create table if not exists public.payroll (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references public.employees(id) on delete cascade,
  basic_salary  numeric(12,2) not null check (basic_salary >= 0),
  allowance     numeric(12,2) not null default 0 check (allowance >= 0),
  deductions    numeric(12,2) not null default 0 check (deductions >= 0),
  net_salary    numeric(12,2) generated always as ((basic_salary + allowance) - deductions) stored,
  payroll_date  date not null,
  created_at    timestamp not null default now(),
  unique (employee_id, payroll_date)
);
create index if not exists payroll_date_idx on public.payroll (payroll_date);

-- ---------- candidates (addition) ----------
create table if not exists public.candidates (
  id                     uuid primary key default gen_random_uuid(),
  source_application_id  varchar not null unique,   -- System A application id; makes the webhook idempotent
  source_reference_code  varchar not null,
  full_name              varchar not null,
  email                  varchar not null,
  contact_number         varchar,
  resume_url             varchar,
  position               varchar not null,
  department             varchar not null,
  offered_basic_salary   numeric(12,2) not null default 0,
  offered_allowance      numeric(12,2) not null default 0,
  proposed_start_date    date,
  recruiter_name         varchar,
  recruiter_email        varchar,
  notes                  text,
  status                 varchar not null default 'Pending Review'
                           check (status in ('Pending Review','Approved','Rejected')),
  recommended_at         timestamp not null default now(),
  reviewed_by            uuid references public.users(id),
  reviewed_at            timestamp,
  review_notes           text,
  employee_id            uuid references public.employees(id),
  created_at             timestamp not null default now()
);
create index if not exists candidates_status_idx on public.candidates (status);

-- Keep salaries.updated_at current on edits.
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists salaries_touch_updated_at on public.salaries;
create trigger salaries_touch_updated_at
  before update on public.salaries
  for each row execute function public.touch_updated_at();

-- The NestJS backend talks to Supabase with the service-role key, which bypasses RLS.
-- RLS is enabled with no policies so the anon key can't read these tables directly.
alter table public.users      enable row level security;
alter table public.employees  enable row level security;
alter table public.salaries   enable row level security;
alter table public.attendance enable row level security;
alter table public.payroll    enable row level security;
alter table public.candidates enable row level security;
