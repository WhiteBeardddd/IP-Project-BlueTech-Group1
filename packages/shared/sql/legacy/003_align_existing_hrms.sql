-- Aligns an HRMS database whose tables were created by hand (users, employees,
-- salaries, attendance, payroll) with what the System B backend expects.
-- Keeps existing rows. Safe to re-run. Includes everything in 002_user_roles.sql.
--
-- Run in the Supabase SQL editor of the HRMS project. If a step fails because
-- existing rows break a rule (e.g. two salary rows for one employee), the error
-- names the constraint: fix those rows and run the file again.

create extension if not exists pgcrypto;

-- ---------- users ----------
alter table public.users alter column id set default gen_random_uuid();
alter table public.users alter column created_at set default now();
alter table public.users add column if not exists role varchar not null default 'EMPLOYEE';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'users_role_check') then
    alter table public.users add constraint users_role_check
      check (role in ('HR_STAFF', 'HR_MANAGER', 'EMPLOYEE', 'HRMS_ADMIN'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_email_lowercase_check') then
    -- NOT VALID: enforced for new/updated rows without rejecting existing ones.
    alter table public.users add constraint users_email_lowercase_check
      check (email = lower(email)) not valid;
  end if;
end $$;

-- ---------- employees ----------
create sequence if not exists public.employee_code_seq;
-- Continue numbering after the highest existing EMP-#### code.
select setval(
  'public.employee_code_seq',
  coalesce((select max(nullif(regexp_replace(employee_id, '\D', '', 'g'), '')::int) from public.employees), 0) + 1,
  false
);
alter table public.employees alter column id set default gen_random_uuid();
alter table public.employees alter column employee_id
  set default ('EMP-' || lpad(nextval('public.employee_code_seq')::text, 4, '0'));
alter table public.employees alter column date_hired set default current_date;
alter table public.employees alter column employment_status set default 'Probationary';
alter table public.employees alter column created_at set default now();
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'employees_employment_status_check') then
    alter table public.employees add constraint employees_employment_status_check
      check (employment_status in ('Probationary', 'Regular', 'Contractual', 'Resigned', 'Terminated')) not valid;
  end if;
end $$;

-- ---------- salaries & payroll: amounts, generated net_salary ----------
update public.salaries set allowance = 0 where allowance is null;
update public.salaries set deductions = 0 where deductions is null;
update public.salaries set basic_salary = 0 where basic_salary is null;
alter table public.salaries alter column id set default gen_random_uuid();
alter table public.salaries alter column basic_salary set default 0;
alter table public.salaries alter column allowance set default 0;
alter table public.salaries alter column deductions set default 0;
alter table public.salaries alter column basic_salary set not null;
alter table public.salaries alter column allowance set not null;
alter table public.salaries alter column deductions set not null;
alter table public.salaries alter column updated_at set default now();

update public.payroll set allowance = 0 where allowance is null;
update public.payroll set deductions = 0 where deductions is null;
alter table public.payroll alter column id set default gen_random_uuid();
alter table public.payroll alter column allowance set default 0;
alter table public.payroll alter column deductions set default 0;
alter table public.payroll alter column basic_salary set not null;
alter table public.payroll alter column allowance set not null;
alter table public.payroll alter column deductions set not null;
alter table public.payroll alter column created_at set default now();

-- net_salary = (basic_salary + allowance) - deductions, computed by Postgres.
-- A plain column is replaced (its values are recomputed from the amounts).
do $$
declare t text;
begin
  foreach t in array array['salaries', 'payroll'] loop
    if not exists (
      select 1 from pg_attribute
      where attrelid = format('public.%I', t)::regclass and attname = 'net_salary' and attgenerated = 's'
    ) then
      execute format('alter table public.%I drop column if exists net_salary', t);
      execute format(
        'alter table public.%I add column net_salary numeric(12,2) generated always as ((basic_salary + allowance) - deductions) stored', t);
    end if;
  end loop;
end $$;

-- ---------- attendance ----------
alter table public.attendance alter column id set default gen_random_uuid();
alter table public.attendance alter column date set default current_date;
alter table public.attendance alter column created_at set default now();
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'attendance_status_check') then
    alter table public.attendance add constraint attendance_status_check
      check (status in ('Present', 'Late', 'Absent', 'On Leave')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'attendance_time_order_check') then
    alter table public.attendance add constraint attendance_time_order_check
      check (time_out is null or time_in is null or time_out >= time_in) not valid;
  end if;
end $$;

-- ---------- uniqueness the API relies on ----------
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'salaries_employee_id_key') then
    alter table public.salaries add constraint salaries_employee_id_key unique (employee_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'attendance_employee_id_date_key') then
    alter table public.attendance add constraint attendance_employee_id_date_key unique (employee_id, date);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'payroll_employee_id_payroll_date_key') then
    alter table public.payroll add constraint payroll_employee_id_payroll_date_key unique (employee_id, payroll_date);
  end if;
end $$;

-- ---------- foreign keys: deleting an employee removes their records ----------
do $$
declare
  t text;
  c record;
begin
  foreach t in array array['salaries', 'attendance', 'payroll'] loop
    for c in
      select conname from pg_constraint
      where conrelid = format('public.%I', t)::regclass and contype = 'f'
        and confrelid = 'public.employees'::regclass
    loop
      execute format('alter table public.%I drop constraint %I', t, c.conname);
    end loop;
    execute format(
      'alter table public.%I add constraint %I foreign key (employee_id) references public.employees(id) on delete cascade',
      t, t || '_employee_id_fkey');
  end loop;
end $$;

create index if not exists attendance_date_idx on public.attendance (date);
create index if not exists payroll_date_idx on public.payroll (payroll_date);

-- ---------- salaries.updated_at on edit ----------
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

-- ---------- candidates (inbox for "Recommended for Hire" from the Job Board) ----------
create table if not exists public.candidates (
  id                     uuid primary key default gen_random_uuid(),
  source_application_id  varchar not null unique,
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
                           check (status in ('Pending Review', 'Approved', 'Rejected')),
  recommended_at         timestamp not null default now(),
  reviewed_by            uuid references public.users(id) on delete set null,
  reviewed_at            timestamp,
  review_notes           text,
  employee_id            uuid references public.employees(id) on delete set null,
  created_at             timestamp not null default now()
);
create index if not exists candidates_status_idx on public.candidates (status);

-- ---------- RLS: only the backend's service-role key can read/write ----------
alter table public.users      enable row level security;
alter table public.employees  enable row level security;
alter table public.salaries   enable row level security;
alter table public.attendance enable row level security;
alter table public.payroll    enable row level security;
alter table public.candidates enable row level security;

-- ---------- first admin ----------
-- Passwords must be bcrypt hashes; plain-text passwords will never log in.
-- Create the first admin here (or run `pnpm create-admin` in apps/system-b/backend):
--
--   insert into public.users (email, password, role)
--   values ('admin@bluetech.local', crypt('change-me-now', gen_salt('bf', 10)), 'HRMS_ADMIN');
--
-- Promote an existing account instead:
--   update public.users set role = 'HRMS_ADMIN' where email = 'you@example.com';
