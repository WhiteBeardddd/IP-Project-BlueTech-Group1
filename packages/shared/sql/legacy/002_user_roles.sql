-- Adds RBAC to System B: one role per user account.
-- Run after 001_hrms_schema.sql. Safe to re-run.
-- Roles: HR_STAFF, HR_MANAGER, EMPLOYEE, HRMS_ADMIN (see src/hrms/enums.ts).

alter table public.users
  add column if not exists role varchar not null default 'EMPLOYEE';

alter table public.users drop constraint if exists users_role_check;
alter table public.users
  add constraint users_role_check
  check (role in ('HR_STAFF', 'HR_MANAGER', 'EMPLOYEE', 'HRMS_ADMIN'));

-- Emails are stored lowercase by the backend; enforce it so logins can't miss.
alter table public.users drop constraint if exists users_email_lowercase_check;
alter table public.users
  add constraint users_email_lowercase_check check (email = lower(email));

-- Bootstrap the first admin (then create everyone else through POST /users).
-- pgcrypto's bcrypt hashes are compatible with the backend's bcryptjs:
--
--   insert into public.users (email, password, role)
--   values ('admin@bluetech.local', crypt('change-me-now', gen_salt('bf', 10)), 'HRMS_ADMIN');
--
-- Or from apps/system-b/backend:  pnpm create-admin <email> <password>
