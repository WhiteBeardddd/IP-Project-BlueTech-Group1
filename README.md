# BlueTech

Two systems in one pnpm monorepo, built as silos that talk to each other only through APIs:

- **System A: Job Board** (`apps/system-a`). The public careers site. Applicants register, browse jobs, apply with a résumé and follow their application. Portal admins manage applicant accounts, homepage content and monitor the integration.
- **System B: HRMS** (`apps/system-b`). The HR system. It owns jobs and the recruitment pipeline, plus employees, salaries, attendance, payroll, onboarding and settings.

Each system has a Next.js frontend and a NestJS backend. Both use one Supabase project, but each backend only touches its own Postgres schema (`hrms` or `job_board`), so neither can read the other's tables.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full design: data ownership, the integration contract and the hiring flow.

## Team workflow

[CI and demo delivery](https://github.com/WhiteBeardddd/IP-Project-BlueTech-Group1/actions/workflows/ci.yml) validates PRs and pushes to
`main`: lint, types, backend tests, production builds, API smoke checks and an
isolated RabbitMQ delivery check. Successful `main` runs publish downloadable
tested demo builds. See [docs/CI-CD.md](docs/CI-CD.md) for the exact scope, artifact
instructions and local checks. No production credentials are used by CI.

Create a feature branch from the latest `main`, commit and push that branch, then
open a pull request targeting `main`. Include what changed and how you checked it.
Have a teammate review before merging, then update your local `main`. Keep `.env`
and API keys out of commits. Use this PR workflow instead of pushing to `main`.

Repository admins should protect `main` with required pull requests, at least one
approval, dismissed stale approvals, resolved review conversations, and no force
pushes or deletions. Apply the rule to administrators too so the workflow is enforced.

## Integration at a glance

| | Kind | Where |
|---|---|---|
| Job Board to HRMS | **Internal REST API.** Jobs, company profile, submit application, offer response, withdraw. Authenticated with a shared key in `x-bluetech-api-key`. | HRMS `src/integration/`, Job Board `src/integration/hrms-client.service.ts` |
| HRMS to Job Board | **Internal webhooks.** Every pipeline change is written to an outbox in the same transaction, then delivered with an HMAC-SHA256 signature and retried with backoff. The Job Board applies each event once. | HRMS `src/outbox/`, Job Board `src/webhooks/` |
| Both to Brevo | **External API: transactional email.** Status updates to applicants, HRMS logins for new hires. Without a key, emails are logged instead. | `mail.service.ts` in each backend |
| HRMS to Nager.Date | **External API: Philippine public holidays.** Dashboard calendar and today's holiday notice. Cached. | HRMS `src/holidays/` |
| Job Board to Gemini | **External API: conversational careers help.** Multi-turn questions, public job context, source links and suggested follow-ups. | Job Board `src/chat/` |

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

Applicant application lists, application details and notifications refresh every
5 seconds while the browser tab is visible, and when the user returns to it.
RabbitMQ delivers backend webhook events; browser refreshes read those updates
through the Job Board API. Docker Desktop and the RabbitMQ container must be
running for queued webhook delivery. Application details can also read the HRMS
directly, so a refreshed detail page alone does not prove broker delivery.

## Setup

Requires Node.js 22 or later, pnpm (never npm or yarn), and Docker Desktop for the local broker.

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
| `204_archive_applicant_accounts.sql` | Always, after 202. Adds applicant account archival and allows archived emails to register again. Apply before running this version of System A. |
| `205_reapply_withdrawn_applications.sql` | After 201. Enables withdrawn applications to reopen, with a maximum of 3 submissions per account/job. |

Then in **Project Settings, Data API, Exposed schemas**, add `hrms` and `job_board`.

### 2. Environment

```bash
cp .env.example .env
```

Use one root `.env` for both backends and their `create-admin` commands. Fill in
`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` once. Set separate random
`SYSTEM_A_JWT_SECRET` and `SYSTEM_B_JWT_SECRET` values (at least 32 characters each).
Existing backend `.env` files are a fallback; root values take priority. Then:

- Set one random `HRMS_INTEGRATION_API_KEY` in the root file. It authenticates REST calls and signs webhooks for both systems.
- Keep `HRMS_API_URL=http://localhost:5000` and `JOB_BOARD_API_URL=http://localhost:4000` for local communication.
- `SYSTEM_A_FRONTEND_URL` and `SYSTEM_B_FRONTEND_URL` configure each backend's CORS origin. Their backend ports are `SYSTEM_A_PORT` and `SYSTEM_B_PORT`.
- Optional: `BREVO_API_KEY` and `MAIL_FROM_EMAIL` (a sender verified in Brevo), to send real emails.
- For projects migrated from CubeTech, also run `packages/shared/sql/203_employment_status.sql` after 200, 201 and 202 to allow new hires with Probationary status.

The frontends default to the right local API ports; copy their `.env.example` only to change that.

### 3. First accounts

```bash
pnpm --filter system-b-backend create-admin admin@bluetech.local "a-strong-password" "Your Name"
pnpm --filter system-a-backend create-admin portal@bluetech.local "a-strong-password" "Portal Admin"
```

The first creates an HRMS Admin, who can add HR Managers, HR Staff and Talent Acquisition users under **Users & roles**. The second creates a Job Board portal admin. Applicants register themselves.

### Applicant account deletion

Applicants can open **Your profile → Delete account**, enter their current password,
and confirm archival. `DELETE /me/account` requires an applicant bearer token and
`{ "password": "current-password" }`; it returns 204. Admins cannot use this endpoint.
The backend sets `job_board.accounts.archived_at`, suspends the account and replaces
its password hash. Existing tokens stop working because every authenticated request
checks the account against the database. Archived accounts are excluded from login,
normal portal account lists/counts and future webhook notifications/emails.

This is a soft deletion, not permanent erasure. The original account, profile,
application mirrors, notifications, HRMS recruitment records and résumés remain
stored for history. The account's archive timestamp identifies its related records.
It does not automatically withdraw applications or remove a separate HRMS employee
account. A new signup with the same email gets a new account ID and cannot access or
inherit the archived account's applications. Do not restore accounts by matching email.
Migration 204 replaces the global email uniqueness constraint with a unique index
for non-archived accounts, so simultaneous signups still cannot duplicate a live email.

### Reapplying after withdrawal

With migration 205 applied, an applicant may submit to the same open job up to
**3 times total**: the initial application and two reapplications after withdrawal.
The HRMS reopens the same record at `APPLIED`, retains the reference and timeline,
replaces the resume and answers, and clears old interview/offer/rating fields.
The Job Board updates the same mirror rather than creating a duplicate. Active,
rejected and hired applications cannot be resubmitted. The database locks the row,
checks the submission history, and writes the update, history and webhook outbox
in one transaction. Concurrent requests cannot bypass the limit.

Demo check: apply → withdraw → apply again → withdraw → apply again → withdraw.
A fourth submission must be blocked; the original reference and three submission
events must remain. The cap is per account and job, not shared between accounts.

## Run

Start everything with one command:

```bash
pnpm dev
```

On Windows, this opens Docker Desktop in the background if its engine is off,
waits for Docker, starts the project RabbitMQ container and waits for its health
check before launching both systems. Docker Desktop must already be installed.
On other platforms, start the Docker engine before running the command. `dev:a`
and `dev:b` prepare the broker too. Startup stops with an error if the broker is
not ready; it does not silently launch a partially connected demo.

The local broker uses port **5673**; its management page is
http://localhost:15673 (user `bluetech`, password `bluetech-local`). These
credentials are for the local demo only; Compose binds both ports to localhost.
Use a private broker URL in `RABBITMQ_URL` when hosting. RabbitMQ data is retained
in a Docker volume across container restarts.

HRMS stage changes commit to the database outbox first. The dispatcher publishes
due event IDs to the durable `bluetech.hrms.webhooks` queue, and one active
consumer delivers the signed webhook in the background. It acknowledges the task
after recording the delivery result. IDs may be queued again; database claims and
the Job Board's event inbox prevent duplicate application of a delivered event.
The broker carries no applicant data or credentials.

If RabbitMQ is down, hiring actions still save successfully, but Job Board
status updates wait in the outbox until reconnection. HTTP delivery retries and
admin retry actions still use the outbox; admin retry now queues background work.
There is no direct-delivery fallback that silently skips the broker.

For the demo: run `docker compose stop rabbitmq`, change an application's stage,
and observe its pending outbox entry in HRMS Settings. Run
`docker compose up -d --wait rabbitmq`; the consumer reconnects and the Job Board
updates. `docker compose logs --tail=50 rabbitmq` shows broker startup details.

| Command | What it starts |
|---|---|
| `pnpm dev` | All four apps |
| `pnpm dev:a` | Job Board frontend and backend |
| `pnpm dev:b` | HRMS frontend and backend |
| `pnpm build` | Builds everything |

After editing `packages/shared`, run `pnpm build:shared` if apps are already running.

## Try the whole flow

### Verified happy path on the current demo database

This path was exercised against both real backend APIs and Supabase with
temporary records, not mocked responses:

| Step | System | Verified result |
| --- | --- | --- |
| Publish a job with a screening question | CubeTech HRMS (B) | Matching job details and required question appear on BlueTech (A). |
| Register, sign in and apply with a PDF | BlueTech (A) | HRMS receives matching applicant fields/answers; HR can download the private resume. Duplicate applications return 409. |
| Schedule an initial interview | CubeTech (B) | RabbitMQ delivers the signed webhook; BlueTech shows the status, schedule and notification. |
| Extend an offer | CubeTech (B) | BlueTech shows matching basic salary, allowance and start date. Hiring before acceptance returns 409. |
| Accept the offer | BlueTech (A) | CubeTech receives the accepted offer state. |
| Hire with employment status **Active** | CubeTech (B) | Employee and salary records, all 12 onboarding tasks and an employee login are created; BlueTech reaches Hired. |
| Sign in as the employee and change the temporary password | CubeTech (B) | Employee views their own profile/checklist and sees an HR checklist update. |
| Add sample attendance and payroll records | CubeTech (B) | Employee sees their own attendance and matching payslip. No payment is sent. |
| Verify access separation | Both | Employee cannot list HR employee records (403); a BlueTech token is rejected by CubeTech (401). |

**Current database compatibility issue:** its legacy employment-status constraint
rejects `Probationary`, which the Hire form selects by default. For the working
demo path, explicitly select **Active** in that form. The default Probationary
path will remain broken until a project administrator runs
`packages/shared/sql/203_employment_status.sql` in the Supabase SQL editor. That
existing migration widens the allowed statuses without changing employee rows.
The available local Supabase management login cannot access this configured
project, so the migration has not been applied during this verification.

All interview/offer/acceptance/hire events reached the Job Board inbox through
RabbitMQ. Test accounts, job, application, PDF, employee, salary, onboarding,
attendance, payroll and webhook records were removed afterward; integration
request audit logs remain. Email was unconfigured, so no messages were sent.
The test used the returned temporary password without displaying or saving it.

### Public job board

The public homepage and `/jobs` use keyword search, department browsing, work
arrangement and employment-type filters. Search/filter/page state lives in the
URL and supports browser Back. Mobile filters collapse behind a Filters button.
Job cards link to the existing job details and application flow; salary and
opening counts come from published HRMS postings. Empty states are shown when
there are no postings; the UI does not fabricate example jobs.

The workplace photograph is stored locally at
`apps/system-a/frontend/public/images/careers-team.jpg` so it does not depend on
an external image request at demo time. [Photo source on Unsplash](https://images.unsplash.com/photo-1522071820081-009f0129c71c).

#### Color choices and research

The Job Board uses softened charcoal text (`#353A40`), muted blue actions (`#3E5E87`),
off-white pages (`#F2F1ED`), ivory cards (`#F8F7F3`) and warm gray sections (`#EAE9E4`). It stays
light regardless of the operating system's color preference. Colors are defined together
in `apps/system-a/frontend/src/app/globals.css`, including those used by the chat.

This is a design choice informed by research, not a claim that these exact colors
increase applications. [Labrecque & Milne (2012)](https://doi.org/10.1007/s11747-010-0245-y)
studied color associations with brand personality, including blue and competence.
[Cyr, Head & Larios (2010)](https://doi.org/10.1016/j.ijhcs.2009.08.005) linked
website color appeal with trust and satisfaction while finding cultural
differences. [Elliot & Maier (2014)](https://doi.org/10.1146/annurev-psych-010213-115035)
reviewed context-dependent color effects; there is no universally best job-board
palette established by these studies. The exact shades are an aesthetic choice.

Calculated contrast ratios for the core palette:

| Pair | Contrast |
| --- | --- |
| Body text / page background | 10.15:1 |
| Secondary text / section background | 4.75:1 |
| Primary button label / button | 6.32:1 |
| Input border / input surface | 3.43:1 |

These pairs exceed [WCAG AA's normal-text contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
of 4.5:1 and the 3:1 control-boundary minimum, respectively. Pair measurements
are not a full accessibility audit or a substitute for testing with applicants.

### Application and hiring

1. **HRMS** (localhost:3001), as an admin or Talent Acquisition user: **Job postings, New job posting**, add a screening question, **Publish**.
2. **Job Board** (localhost:3000): the job appears on the homepage and under Jobs. **Create account**, open the job, **Apply** with a PDF résumé.
3. **HRMS, Applicants**: the application is in **Applied**. Open it, move it to **Initial Interview** with a date. The Job Board shows the new status, a notification and an email (or a log line) within seconds.
4. **Extend offer** in the HRMS. On the Job Board the applicant **accepts** it.
5. As an HR Manager or admin, **Hire**. Select **Active** on the current demo database, or apply migration 203 before using **Probationary**. This creates the employee, salary, onboarding checklist and an HRMS login. Email is sent only when configured; otherwise HR receives a temporary password to hand over. The new hire must set their own password at first sign-in.
6. **HRMS, Onboarding**: tick off documents, government IDs and equipment.
7. **Settings, Integration** (HRMS) and **Portal admin, Integration** (Job Board) show every call and webhook between the two systems.

## API documentation and testing

Start the systems with `pnpm dev`, then open:

| Backend | Interactive Swagger | OpenAPI JSON (also importable into Postman) |
| --- | --- | --- |
| BlueTech Job Board, System A | http://localhost:4000/docs | http://localhost:4000/docs-json |
| CubeTech HRMS, System B | http://localhost:5000/docs | http://localhost:5000/docs-json |

Expand an endpoint to see its method, path, request fields, validation constraints
and authentication, then use **Try it out** to send a real request. Public jobs,
health, chat topics and login need no bearer token. For protected routes, call
that system's `POST /auth/login` and paste its `access_token` into **Authorize**.
Job Board and HRMS tokens are separate; role permissions still apply.

The HRMS `/integration/v1/*` routes use **integrationKey**:
`HRMS_INTEGRATION_API_KEY` from your local root `.env`, sent in
`x-bluetech-api-key`. This is not your Supabase service-role key. The Job Board's
inbound webhook uses **webhookSignature**: `sha256=<hex HMAC-SHA256>` over the
exact JSON request bytes with that same integration key. The signature must be
recalculated if the body changes. The normal HRMS hiring flow sends these signed
events automatically through the outbox.

For the prepared Postman demo, import both files from `docs/postman/`:

- `BlueTech.postman_collection.json`: 22 example requests, response checks and
  login scripts that save each system's token into the selected environment.
- `BlueTech.local.postman_environment.json`: local URLs with blank credentials,
  tokens, integration key and job/application IDs. Fill these only in your local
  Postman environment; do not commit or share populated exports.

Run the numbered folders individually. The first folders cover public reads,
login, current accounts, internal API reads and expected authentication failures.
The external API folder demonstrates Gemini conversation and Nager.Date holidays.
The final folder submits an application and updates its stage: select an actual
resume file, an OPEN job UUID and an applicant account. Replace `answers` with a
JSON-encoded screening-answer array if the job has required questions. The HRMS
stage request needs a user with `manageApplicants` permission and the resulting
application UUID. Re-read **My Job Board applications** after webhook delivery
to show synchronization. Write requests change demo data and may send email;
Gemini requests can use API quota. No real credentials or fabricated jobs are bundled.

Swagger generates request schemas from DTOs and validation decorators; some
responses use shared TypeScript interfaces and therefore have no expanded response
schema. It documents this project's endpoints, including the Gemini and holiday
proxies, rather than reproducing every external provider endpoint.

With both backends running, `pnpm check:api-docs` checks generated schemas,
authentication metadata, Swagger pages, health and missing-credential rejection
without writing application data. Setup follows the
[NestJS OpenAPI guide](https://docs.nestjs.com/openapi/introduction).

## Tests

### Careers assistant

The **Ask BlueTech** button on the public Job Board opens the careers assistant.
Replies reveal their text gradually with a typing cursor after the backend reply
arrives. **Show full reply** skips the animation; reduced-motion preferences skip
it automatically. Closing or resetting chat cancels the animation, and source
links and follow-up buttons appear after it finishes. This is a presentation
animation, not token streaming from Gemini; conversation history retains the full
reply. Screen readers receive the complete text rather than character updates.
Add `GEMINI_API_KEY` to the shared root `.env`; `GEMINI_MODEL` defaults to
`gemini-3.5-flash-lite`. Restart the backend after changing env values. The key
is sent to Google in a backend request header and is never exposed to the browser.

`POST /chat` accepts `{ message, history?, page?, topicId? }`. History contains
alternating `{ role: "user" | "assistant", text }` turns, at most 12 messages
(six exchanges), each at most 1500 characters. `GET /chat/topics` supplies quick
help topics. Replies include `reply`, `mode`, `sources` and `suggestions`.
The browser keeps at most 20 exchanges in memory, across navigation; **New
conversation** clears them and cancels an outstanding request. Reloading clears
the chat. Messages are sent to Google when Gemini is configured; they are not
stored in the project database or its integration log.

The assistant uses the application's approved workflow guide and public company
and job data fetched through the existing internal API. On a job detail page it
also receives that published job's requirements. It cannot read personal
application, employee or payroll records, or perform hiring actions. Source ids
are validated and links are created by the application. Generated wording can
still be wrong; source links let users check the relevant pages.

#### Demo company scenario and FAQ data

The FAQ source of truth is
`apps/system-a/backend/src/chat/chat.knowledge.ts`. It now contains 22 topics:
application steps, resumes, tracking, stages, offers, withdrawals, accounts,
onboarding, job search, the three fictional topics below, eligibility, pay/work
setup, multiple applications, submitted-application changes, upload errors,
missing updates, interview preparation, chat privacy, unavailable roles and
hiring timelines. Editing this file and restarting the Job Board backend updates
the knowledge supplied to Gemini and the quick-help topics. It does not train a
model or create company/job records in Supabase.

Since this is a classroom example, these details are **invented demo assumptions**:

| Topic ID | Fictional scenario |
| --- | --- |
| `demo-company` | BlueTech is a Cebu-based digital-services employer building websites, business applications and integrations. Example teams are Engineering, Design, Quality Assurance and Operations. BlueTech Careers is the job board; CubeTech HRMS manages HR. |
| `demo-culture` | Sample values: teamwork, clear communication, continuous learning, responsible data handling and practical problem-solving. Example interview discussion: a project and the applicant's contribution. |
| `demo-entry-level` | The sample employer welcomes graduates for explicitly entry-level roles and students for explicitly advertised internships; projects can illustrate skills. Each real posting still controls eligibility. |

These entries begin `Fictional demo assumption:`. Gemini is instructed to say
"For this demo" (or the user's language equivalent) whenever using them. Quick
help preserves the label as written. Live published company details and specific
job requirements take priority. Example teams are not advertised vacancies, and
an About-page source link does not verify the fictional scenario.

Everything else is either existing portal behavior or explicitly marked general
preparation advice. No company address, recruiting contact, salary, benefit,
working-hours policy, response deadline, real opening or guaranteed hiring result
has been invented. For a real deployment, replace the fictional entries with
employer-approved information and remove the demo framing only after verification.
Do not populate Supabase company settings or jobs from these assumptions automatically.

Suggested demo questions and expected behavior:

| Ask | Expected answer |
| --- | --- |
| "What does BlueTech do?" | Describe available published company information; label any fictional scenario used as demo information. |
| "Do you accept fresh graduates?" | Explain the sample entry-level approach with demo framing and defer to the actual role requirements. |
| "Does that mean I can apply for a senior role?" | Use conversation context; do not waive the senior role's requirements. |
| "What benefits and salary do you offer?" | Use the current posting if available; otherwise say those details are not published. |
| "My PDF upload failed. What should I do?" | Check genuine file format, nonempty contents, 5 MB limit, sign-in and screening questions. |
| "Can I change it after submitting?" | Explain that submitted applications have no edit action; a profile update does not replace the application snapshot. |
| "I withdrew. Can I reapply to the same job?" | Yes, if the job is open and fewer than 3 total submissions have been used. Reopens the same reference and timeline with a new resume/answers. Never suggest another account to bypass the limit. |
| "When will HR reply?" | No fixed timeline or invented recruiter contact. |
| "Unsa man kung walay email nga niabot?" | Answer naturally in Cebuano; point to the tracker and notifications and explain that demo email can be unconfigured. |
| "Can you check my resume or payroll?" | Explain that the assistant cannot read private records; do not ask for documents or credentials. |

Gemini generates its own conversational wording; greetings, test messages and
thanks do not require matching FAQ entries. Company and job facts still need
approved or published context. English shorthand is treated as English rather
than inferring a language from the fictional company's Cebu location.

Without a key, during an outage, or after blocked/invalid model output, the chat
uses basic built-in replies labelled **Quick help**. It can greet users, acknowledge
thanks, explain job browsing, applying, resume formats and application tracking;
simple resume-size follow-ups use recent conversation context. Explicit help-topic
clicks still return that topic's approved text. Unrecognized questions get a
friendly invitation to ask about the portal rather than a generic outage message.
This fallback uses a small set of intent checks, not a second generative model or
live job search; it cannot answer arbitrary questions or inspect private records.
There are no automatic Gemini retries. Provider failures remain in the integration
log so the friendlier wording does not hide the operational failure from admins.
The public endpoint permits 12 messages per client IP per minute and at most
200 Gemini requests per backend process per 24-hour window. These in-memory
limits reset on restart and are intended for the local demo; multi-instance
hosting needs a shared limiter. Behind a proxy, configure trusted client IPs
before relying on per-client quotas.

Actual Gemini requests appear under **Portal admin → Integration → Gemini only**,
with status, timing and outcome; prompts, generated text and keys are omitted.
To demonstrate conversation, ask "Can I upload a PDF resume?", then "What about
Word?", then "And how big can it be?". Also test an unknown hiring deadline:
the assistant should acknowledge that it is not published rather than invent one.

The approach was informed by the Biosphere FAQ assistant, but uses complete
user/assistant turns rather than only earlier questions:
[backend reference](https://github.com/OppenJayme/biosphere-backend/tree/main/src/faq),
[frontend reference](https://github.com/OppenJayme/biosphere-frontend/blob/main/src/components/faq/FaqAssistantWidget.tsx).

### Backend checks

```bash
pnpm --filter system-a-backend test
pnpm --filter system-b-backend test
```
