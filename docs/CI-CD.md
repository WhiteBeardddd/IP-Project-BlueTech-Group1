# CI and local-demo delivery

The GitHub Actions workflow is `.github/workflows/ci.yml`. It validates pull requests
to `main`, pushes to `main`, and manual runs. The selected CD target is a downloadable
tested build, not a live website deployment.

## What the pipeline checks

1. Installs Node 24 and the pnpm version pinned in `package.json` (12.6.0).
2. Installs dependencies with `--frozen-lockfile`.
3. Builds `@bluetech/shared` before anything imports its compiled contracts.
4. Runs the existing linters and TypeScript checks across the workspace.
5. Runs both backend unit suites, both HTTP health suites and startup-helper tests.
6. Builds all five packages sequentially to limit runner memory use.
7. Starts both compiled APIs and both production frontends on isolated test ports.
8. Checks health, HTML pages, Swagger schemas, rejected unauthenticated requests,
   and publish/consume/acknowledgment through an isolated RabbitMQ queue.
9. On successful `main` runs only, delivers the source plus compiled builds as a
   `.tar.gz` artifact with its source commit and SHA-256 checksum, retained 14 days.

Every action is pinned to its reviewed release commit. The workflow token has
read-only repository permissions, and checkout does not persist Git credentials.
No production Supabase, Gemini or email credentials are required. The RabbitMQ
service is temporary; its credentials are test-only. No migrations or applicant
mutations run against your live database.

The smoke check intentionally uses an unreachable dummy Supabase URL and disables
external providers. It proves startup, API contracts, authentication rejection,
HTML serving and broker transport. It does **not** prove live SQL migrations,
the complete hiring workflow, browser interactions or external-provider uptime.
Those remain covered by the documented manual demo/UAT checks. The linters report
existing warnings without failing; actual errors, test failures and failed builds
stop delivery.

## Download and run the delivered build

Open the repository's **Actions → CI and demo delivery → a successful main run**.
Download `bluetech-demo-<commit>`. Extract the GitHub ZIP, then extract
`bluetech-demo.tar.gz` into a new folder. `SOURCE_COMMIT.txt` identifies the source.
The adjacent checksum file lets you verify the archive before extracting it.

In that extracted `bluetech-demo` folder:

```powershell
pnpm install --frozen-lockfile
Copy-Item .env.example .env
# Fill in your own Supabase settings and secrets in .env.
pnpm start:demo
```

Use Node 24, pnpm 12.6.0 and Docker Desktop. Prepare the database schemas and
migrations using the README. The bundle excludes dependencies, build caches,
development output and untracked local files. The repository does not track real
`.env` files. The downloaded build still needs dependencies and your own settings;
it is not an offline installer.

The production frontends use ports 3000/3001 and backends 4000/5000. Stop any
development instances using those ports before running the built demo.
`pnpm start:demo` prepares the local broker before starting all four compiled apps.
The frontend API URLs use the local defaults embedded at build time. Rebuild the
frontends with appropriate `NEXT_PUBLIC_API_URL` values for another deployment.

## Local checks and presentation

```powershell
pnpm build:shared
pnpm lint
pnpm typecheck
pnpm test
pnpm -r --workspace-concurrency=1 build
pnpm check:built-apps
```

For the final smoke command, run RabbitMQ first. It uses `RABBITMQ_URL` from the
process environment, falling back to the documented local demo broker, and starts
test servers on 3010/3011/4010/5010. It never loads your real `.env` as test settings.

To present CI, show the commit, successful workflow steps, and resulting artifact.
Explain: “CI validates the changes; our CD step delivers the tested build for a
local demo.” Do not describe artifact delivery as automatic production deployment.
Repository administrators can require the check **Validate all apps and deliver
demo build** in branch protection; creating a workflow alone does not protect main.
