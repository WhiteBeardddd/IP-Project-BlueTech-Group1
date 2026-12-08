-- Retain applicant history while allowing a fresh signup with the same email.
begin;

alter table job_board.accounts add column if not exists archived_at timestamptz;
alter table job_board.accounts drop constraint if exists accounts_email_key;

create unique index if not exists accounts_live_email_key
  on job_board.accounts (email) where archived_at is null;

comment on column job_board.accounts.archived_at is
  'Self-deleted account: retained with its application/notification history; excluded from login and active account queries.';

commit;
notify pgrst, 'reload schema';
