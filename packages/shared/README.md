# @bluetech/shared

Shared TypeScript contracts for System A (Job Board) and System B (HRMS).

| Path | Contents |
|---|---|
| `src/common.ts` | Primitive aliases, `HealthResponse`, pagination |
| `src/hrms/database.types.ts` | Supabase `Database` type for `createClient<Database>()` |
| `src/hrms/entities.ts` | API models: `Employee`, `Salary`, `Attendance`, `Payroll`, `Candidate`, `Payslip` |
| `src/hrms/dto.ts` | HRMS request bodies and query params |
| `src/hrms/permissions.ts` | HRMS role -> permission matrix, `hasPermission()` |
| `src/job-board/database.types.ts` | Supabase `JobBoardDatabase` type for System A |
| `src/job-board/*` | Job, application and pipeline types, plus `canTransition()` |
| `src/integration/candidate-recommend.ts` | System A -> System B webhook payload |
| `src/api/routes.ts` | Ports, route paths, `buildPath()` |
| `sql/001_hrms_schema.sql` | HRMS (System B) schema |
| `sql/002_user_roles.sql` | Adds `users.role` for HRMS RBAC |
| `sql/003_align_existing_hrms.sql` | For HRMS tables created by hand: adds what the backend needs (use instead of 001 + 002) |
| `sql/101_job_board_schema.sql` | Job Board (System A) schema, stage-transition function, `resumes` bucket |

## Usage

Add to an app's `package.json`:

```json
"@bluetech/shared": "workspace:*"
```

```ts
import type { Database, Employee, CreateEmployeeDto } from '@bluetech/shared';
import { HRMS_ROUTES, ATTENDANCE_STATUSES } from '@bluetech/shared';
```

The package compiles to `dist/`. Root `pnpm dev` and `pnpm build` build it first; run `pnpm --filter @bluetech/shared build` after editing it if an app is already running.
