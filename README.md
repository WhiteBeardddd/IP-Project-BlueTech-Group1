# BlueTech

Two systems in one pnpm monorepo, built as silos that talk to each other only through APIs:

- **System A: Job Board** (`apps/system-a`). The public careers site. Applicants register, browse jobs, apply with a résumé and follow their application. Portal admins manage applicant accounts, homepage content and monitor the integration.
- **System B: HRMS** (`apps/system-b`). The HR system. It owns jobs and the recruitment pipeline, plus employees, salaries, attendance, payroll, onboarding and settings.

Each system has a Next.js frontend and a NestJS backend. Both use one Supabase project, but each backend only touches its own Postgres schema (`hrms` or `job_board`), so neither can read the other's tables.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full design: data ownership, the integration contract and the hiring flow.

## Integration at a glance

| | Kind | Where |
|---|---|---|
| Job Board to HRMS | **Internal REST API.** Jobs, company profile, submit application, offer response, withdraw. Authenticated with a shared key in `x-bluetech-api-key`. | HRMS `src/integration/`, Job Board `src/integration/hrms-client.service.ts` |
| HRMS to Job Board | **Internal webhooks.** Every pipeline change is written to an outbox in the same transaction, then delivered with an HMAC-SHA256 signature and retried with backoff. The Job Board applies each event once. | HRMS `src/outbox/`, Job Board `src/webhooks/` |
| Both to Brevo | **External API: transactional email.** Status updates to applicants, HRMS logins for new hires. Without a key, emails are logged instead. | `mail.service.ts` in each backend |
| HRMS to Nager.Date | **External API: Philippine public holidays.** Dashboard calendar and today's holiday notice. Cached. | HRMS `src/holidays/` |

## Folder structure

```
apps/
  system-a/frontend   Job Board UI (Next.js, port 3000)
  system-a/backend    Job Board API (NestJS, port 4000)
  system-b/frontend   HRMS UI (Next.js, port 3001)
  system-b/backend    HRMS API (NestJS, port 5000)
packages/
  shared/             @bluetech/shared: types, DTOs, the integration contract, pipeline rules, SQL
docs/
  ARCHITECTURE.md
```

Each backend exposes `GET /health`, which returns `{"status":"ok"}`.

## Setup

Requires Node.js and pnpm (never npm or yarn).

```bash
pnpm install
```

### 1. Database (Supabase)

In the Supabase SQL editor, run these files from `packages/shared/sql/` in order:

| File | When |
|---|---|
| `200_move_to_silo_schemas.sql` | Only if the project already has the old `public` tables. It moves HR data into `hrms` and drops the old Job Board tables. |
| `201_hrms_schema.sql` | Always. Creates the `hrms` schema. |
| `202_job_board_schema.sql` | Always. Creates the `job_board` schema. |

Then in **Project Settings, Data API, Exposed schemas**, add `hrms` and `job_board`.

### 2. Environment

```bash
cp apps/system-a/backend/.env.example apps/system-a/backend/.env
cp apps/system-b/backend/.env.example apps/system-b/backend/.env
```

Fill in `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and a `JWT_SECRET` in both. Then:

- Set the **same** random `HRMS_INTEGRATION_API_KEY` in both files. It authenticates the REST calls and signs the webhooks.
- In the HRMS `.env`, set `JOB_BOARD_API_URL=http://localhost:4000` so webhooks reach the Job Board.
- Optional: `BREVO_API_KEY` and `MAIL_FROM_EMAIL` (a sender verified in Brevo) in both, to send real emails.

The frontends default to the right local API ports; copy their `.env.example` only to change that.

### 3. First accounts

```bash
pnpm --filter system-b-backend create-admin admin@bluetech.local "a-strong-password" "Your Name"
pnpm --filter system-a-backend create-admin portal@bluetech.local "a-strong-password" "Portal Admin"
```

The first creates an HRMS Admin, who can add HR Managers, HR Staff and Talent Acquisition users under **Users & roles**. The second creates a Job Board portal admin. Applicants register themselves.

## Run

| Command | What it starts |
|---|---|
| `pnpm dev` | All four apps |
| `pnpm dev:a` | Job Board frontend and backend |
| `pnpm dev:b` | HRMS frontend and backend |
| `pnpm build` | Builds everything |

After editing `packages/shared`, run `pnpm build:shared` if apps are already running.

## Try the whole flow

1. **HRMS** (localhost:3001), as an admin or Talent Acquisition user: **Job postings, New job posting**, add a screening question, **Publish**.
2. **Job Board** (localhost:3000): the job appears on the homepage and under Jobs. **Create account**, open the job, **Apply** with a PDF résumé.
3. **HRMS, Applicants**: the application is in **Applied**. Open it, move it to **Initial Interview** with a date. The Job Board shows the new status, a notification and an email (or a log line) within seconds.
4. **Extend offer** in the HRMS. On the Job Board the applicant **accepts** it.
5. As an HR Manager or admin, **Hire**. This creates the employee, salary, onboarding checklist and an HRMS login, and emails the new hire. They must set their own password at first sign-in.
6. **HRMS, Onboarding**: tick off documents, government IDs and equipment.
7. **Settings, Integration** (HRMS) and **Portal admin, Integration** (Job Board) show every call and webhook between the two systems.

## Tests

```bash
pnpm --filter system-a-backend test
pnpm --filter system-b-backend test
```
