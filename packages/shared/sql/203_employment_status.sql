-- Run once on a project migrated from CubeTech (after 200 -> 201 -> 202).
-- The moved hrms.employees table kept CubeTech's status rule, which rejects
-- 'Probationary', the status given to new hires, so hiring failed.
-- This widens it to every status the HRMS uses. Existing rows are untouched.
-- Already included in 201 for new projects. Safe to re-run.

alter table hrms.employees drop constraint if exists employees_employment_status_check;
alter table hrms.employees add constraint employees_employment_status_check
  check (employment_status in ('Probationary','Regular','Contractual','Active','On Leave','Resigned','Terminated'));
alter table hrms.employees alter column employment_status set default 'Probationary';
