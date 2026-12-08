# Architecture

BlueTech is two **silo services** in one repository. Each owns its data and its UI, and they cooperate only through a documented integration contract (`packages/shared/src/integration/contract.ts`). Either system can be down without corrupting the other: the Job Board serves cached jobs and its mirror of applications, and the HRMS keeps queuing webhooks until the Job Board is back.

```
            Applicant                                   HR team
               |                                           |
   +-----------v-----------+                   +-----------v-----------+
   |  Job Board frontend   |                   |    HRMS frontend      |
   |  Next.js :3000        |                   |    Next.js :3001      |
   +-----------+-----------+                   +-----------+-----------+
               | JWT                                       | JWT
   +-----------v-----------+   REST, API key   +-----------v-----------+
   |  Job Board backend    | ----------------> |    HRMS backend       |
   |  NestJS :4000         |                   |    NestJS :5000       |
   |                       | <---------------- |                       |
   +-----+-----------+-----+  webhooks, HMAC   +-----+-----------+-----+
         |           |                               |           |
   job_board schema  |                        hrms schema        |  Nager.Date
   (Supabase)        +------ Brevo email ------------+           |  (holidays)
```

## Who owns what

| Data | Owner | The other system sees it through |
|---|---|---|
| Jobs, screening questions | HRMS (`hrms.jobs`) | `GET /integration/v1/jobs`, cached 30 s (stale copy kept 6 h) |
| Company name, about, departments | HRMS | `GET /integration/v1/company` |
| Applications, pipeline stage, notes, ratings, offers | HRMS (`hrms.applications`, `application_events`, `application_notes`) | An applicant-safe view (no ratings or internal notes) via REST and webhooks |
| Résumé files | HRMS (`resumes` storage bucket) | Uploaded through the Job Board, streamed straight to the HRMS |
| Employees, salaries, attendance, payroll, onboarding | HRMS | Not shared |
| Applicant accounts, profiles | Job Board (`job_board.accounts`) | The HRMS only stores an opaque `applicant_ref` |
| Applicant notifications, homepage content | Job Board | Not shared |
| Mirror of each applicant's applications | Job Board (`job_board.applications`) | Kept current by webhooks; used when the HRMS is down |

## Internal API: Job Board to HRMS

All routes are under `/integration/v1` on the HRMS and require `x-bluetech-api-key` (the shared `HRMS_INTEGRATION_API_KEY`). They are excluded from user JWT auth.

| Route | Purpose |
|---|---|
| `GET /company` | Company profile and open roles per department |
| `GET /jobs`, `GET /jobs/:id` | Open jobs only (drafts and closed jobs are invisible) |
| `POST /applications` | Multipart: résumé file plus fields. Checks the file's magic bytes and required screening answers. Blocks active duplicates; a withdrawn record may reopen up to 3 total submissions per account/job, retaining its reference and timeline. Migration 205 enforces the cap under a row lock. |
| `GET /applications/:id?applicant_ref=` | The applicant's view, including timeline and offer |
| `POST /applications/:id/offer-response` | Accept or decline an offer |
| `POST /applications/:id/withdraw` | Applicant withdraws |

The Job Board's `HrmsClient` logs every call to `job_board.integration_log` and maps errors: 4xx validation errors pass through to the applicant, an invalid key becomes 502, and an unreachable HRMS becomes 503.

## Internal API: HRMS to Job Board (webhooks)

1. HR moves an application. The SQL function `hrms.transition_application` updates the row, writes an `application_events` row and inserts an `hrms.outbox` row in **one transaction**, so a status change is never lost or sent without being saved.
2. `WebhookDispatcher` sweeps the outbox every 5 seconds (and immediately after a change), publishing due outbox IDs to the durable RabbitMQ queue `bluetech.hrms.webhooks`. One active consumer, with prefetch 1, claims each due row with a lease, builds an `HrmsWebhookEvent` with the applicant view, and POSTs it to `JOB_BOARD_API_URL/integration/v1/webhooks/hrms` with `x-bluetech-signature: sha256=<HMAC of the raw body>`. The broker task is acknowledged after the outcome is saved. Publishing uses persistent messages and publisher confirmations. Repeated IDs are safe because the database claim skips sent or leased entries. A broker outage leaves rows due in the outbox for a later sweep; requests never fall back to direct webhook delivery.
3. Failures back off exponentially (5 s doubling, capped at 15 minutes, up to 8 attempts), then the row is marked `FAILED`. HRMS admins can retry it from **Settings, Integration**.
4. The Job Board verifies the signature against the exact bytes received, records the event in `webhook_inbox` keyed by `event_id` (a repeat delivery is acknowledged but not re-applied), updates its mirror, creates a notification and emails the applicant.

## External APIs

- **Brevo** (`POST https://api.brevo.com/v3/smtp/email`). The Job Board emails applicants on every status change. The HRMS emails new hires their login. If `BREVO_API_KEY` is empty, both log the email instead. If the HRMS cannot email a new hire, the hire result shows the temporary password once, so HR can hand it over.
- **Nager.Date** (`GET https://date.nager.at/api/v3/PublicHolidays/{year}/PH`). Upcoming holidays on the HRMS dashboard and a notice when today is a holiday. Cached per year; an outage only hides the card.

## Conversational careers assistant

The Job Board's public `POST /chat` calls Google's Gemini API from the backend.
The browser sends a bounded history of user and assistant turns, plus its current
page. The backend supplies approved workflow knowledge and public jobs/company
information through `PortalService`; it never reads the HRMS schema directly or
includes private applicant/employee data. The model returns structured JSON;
known source ids map to application-owned links. No generated tools or actions
are executed. Gemini request metadata is recorded by the existing integration
monitor with target `GEMINI`; conversation contents are not recorded.

Quick help remains available without Gemini. Provider timeouts, rate limits,
blocked responses and malformed output fall back to an explicitly labelled
guide. Per-process request limits bound public usage. See the root README for
environment setup, API shape, limits and a short conversation demo.

## Recruitment pipeline

```
APPLIED > SCREENING > INITIAL_INTERVIEW > TECHNICAL_EXAM > FINAL_INTERVIEW > OFFER > HIRED
                       (any open stage can go to REJECTED; the applicant can WITHDRAW)
```

The rules live in `packages/shared/src/recruitment/pipeline.ts` and are enforced by the HRMS:

- HR may move forward to any later stage up to Final Interview (stages can be skipped) or reject from any open stage.
- **Offer** is entered only by extending an offer (salary, allowance, start date), and can be revised while pending.
- **Hired** requires an accepted offer and the `hireApplicants` permission (HR Manager or HRMS Admin).
- **Withdrawn** is set only by the applicant, or by declining an offer.

Interview and exam stages carry a date and place that the applicant sees. A note on a move is shown to the applicant unless it is marked internal.

## Hiring and onboarding

`POST /applications/:id/hire` in the HRMS:

1. Creates the employee (next `BT-` code) and salary from the accepted offer, rolling both back if either fails.
2. Creates the onboarding checklist: signed contract, NBI clearance, medical certificate, SSS, PhilHealth, Pag-IBIG and TIN numbers, ID photo, laptop, HRMS login, payroll bank account, day-one orientation, with due dates counted from the start date.
3. Creates an EMPLOYEE login with a random temporary password and `must_change_password`, then emails it through Brevo. The HRMS forces a password change at first sign-in.
4. Moves the application to Hired, which notifies the Job Board.

## Roles

**HRMS**

| Role | Can |
|---|---|
| HRMS Admin | Everything, including users, company settings, departments and integration health |
| HR Manager | HR records, payroll, recruitment, hiring, onboarding |
| HR Staff | HR records, payroll, onboarding, dashboard |
| Talent Acquisition | Job postings, applicant pipeline, offers, onboarding, dashboard |
| Employee | Their own profile, attendance, payslips and onboarding checklist |

**Job Board**

| Role | Can |
|---|---|
| Applicant | Apply, track applications, respond to offers, withdraw, edit profile |
| Portal Admin | Suspend or reactivate applicants, edit homepage content and featured jobs, view integration logs and the webhook inbox, ping the HRMS |
