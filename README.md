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

### Careers assistant

The **Ask BlueTech** button on the public Job Board opens the careers assistant.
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
| "I withdrew. Can I reapply to the same job?" | Explain the same-account duplicate restriction; do not recommend a second account as a workaround. |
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
