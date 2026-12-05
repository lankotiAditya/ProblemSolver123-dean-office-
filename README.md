# Dean’s office — IIM Lucknow

A React + Vite + TypeScript dashboard backed by a local Node API and SQLite database. All people, projects, publications and figures are fictional demo data. The supplied logo is preserved unchanged.

## GitHub and live deployment

Source repository: [lankotiAditya/ProblemSolver123-dean-office-](https://github.com/lankotiAditya/ProblemSolver123-dean-office-).

For a shared live app, use the included **Render Blueprint** (`render.yaml`): connect the repository in Render → New → Blueprint, select the Free plan with no disk, and deploy. It hosts the frontend and Node API together with a temporary demo SQLite database. Free instances sleep when idle; all records and uploaded demo files reset on a sleep, restart or deployment. The `onrender.com` URL is issued after deployment. GitHub Pages cannot host the database/API. No live deployment URL is bundled with the source.

Follow [deployment instructions](docs/DEPLOYMENT.md) and [collaboration instructions](CONTRIBUTING.md). Pull requests and main pushes run build/backend checks in GitHub Actions. The project also includes a Dockerfile. Runtime databases, exports, recordings, secrets and generated files are excluded from Git.

## Free shareable browser demo

GitHub Pages publishes an interactive demo at `https://abhinav-datta.github.io/dean-office-demo/` after the **Publish free browser demo** workflow succeeds. It runs SQLite/WebAssembly in the visitor’s browser and reuses the same business rules as the Node server. Changes and demo attachments are stored in IndexedDB for that browser only; visitors do not share a database. The visible banner explains this and provides **Reset my demo**. Only freshly seeded fictional data is bundled—never the local working database.

The free demo is published from the deployment fork `Abhinav-Datta/dean-office-demo`; the shared development repository remains unchanged in ownership. That deployment fork’s Settings → Pages must use **GitHub Actions** as the publishing source. The Pages workflow builds with `npm run build:pages -- --base /dean-office-demo/`. No Node host, Render account, card or paid disk is required. The normal `npm run dev`, `npm start` and Swagger API continue to use the actual Node backend. This browser demo does not expose a remote HTTP API; Swagger UI remains available with the full backend.

Run `npm run test:pages` after the Pages build to verify approvals, uploads, faculty editing, browser persistence and visitor isolation with no API server.

## Swagger UI

Open **http://127.0.0.1:5173/api/docs** during development, or **http://localhost:3001/api/docs** with the production server. The OpenAPI 3.0.3 specification is available at `/api/openapi.json` and can be downloaded from the docs page or imported into Postman.

The reference covers every business API route, grouped by workflow, with body schemas, examples, status codes and response models. **Try it out** calls the same-origin API and writes to that server’s database. First execute `GET /api/dashboard`; use `term.id` and `version` as `termId` and `expectedVersion`, then refresh after each change. Record CRUD also requires `recordsVersion` from `GET /api/records?term=1`. Office actions require valid documents, balances and current workflow stages; a 400/409 explains what must be fixed. Document uploads use **base64 JSON**, not multipart form data.

Swagger UI is served locally from the pinned npm package, without a CDN or external validator. `npm run dev`, `npm run build`, `npm run preview` and backend tests prepare its assets automatically. After `npm ci`, run `npm run build` before `npm start`, as usual. Edit the contract in `backend/docs/openapi.mjs` and presentation in `backend/docs/ui.mjs`. Run `npm run test:swagger` after a build to verify rendering and executing a read in Chrome. The production bundle test also checks the docs and assets without node_modules.

## Project structure

```text
frontend/                  React UI, assets and frontend configuration
  src/components/          Reusable screen components
  src/styles/              Theme tokens and motion settings
  public/assets/           Original supplied logo
  index.html
  vite.config.ts
  tsconfig.json
backend/                   Node API, SQLite and business rules
  fixtures/demo-data.mjs    Fictional database seed data
  docs/                    OpenAPI contract and Swagger UI
  migrations/              Numbered SQL migrations
  http.mjs                 Production server entry point
  db.mjs                   Database lifecycle and transactions
tests/
  backend/                 API and business-rule tests
  browser/                 UI and accessibility checks
  deployment/              Production bundle/restart check
  helpers/                 Isolated test-server fixture
scripts/                   Screenshot, recording and preview utilities
docs/                      Deployment instructions
.github/                   Collaboration templates and CI
package.json               Shared dependencies and root-level commands
```

Run all npm commands from the repository root. The frontend builds into root `dist/`; the backend serves that build and the API together. Backend fixtures are independent of frontend code. Existing databases remain in root `database/` and are not moved or reseeded by this reorganization.

## Run

Requires **Node.js 24 or newer** (uses built-in `node:sqlite`; no database service or account required).

```sh
npm install
npm run dev
```

Open http://localhost:5173. One command runs both the dashboard and API. The database is created and seeded once at `database/research-desk.sqlite`; subsequent starts reuse the saved records. Development and preview servers bind to localhost.

For a production build served locally:

```sh
npm run build
npm start
```

Open http://localhost:3001. `PORT` changes the port; `DATABASE_PATH` changes the SQLite file location. `npm run preview` also includes the API. This is an unauthenticated demo. The deployment configuration supports a hosted instance; see the instructions above. Public demo users share the hosted database.

## Approval desk

The default screen is a unified document register for **Consultancy, Research and MDP**. Faculty workload and project tools remain accessible from the navigation rail. The removed **Faculty & research** tab is not part of the approval desk.

- Register an email, hard-copy or portal request. Keep the email text as an original attachment, or record the physical file/tray reference and upload a scan. No email integration is configured.
- Seed-money reimbursements require an IOM, bill and proof of payment. Books/resources require a request letter. Staff can explicitly require a quotation. Upload PDF, PNG, JPG, plain text or EML up to 5 MB per file; preview/download originals and retain replaced versions. Mark each required document checked after manual office review.
- Mark ready for Dean after all required documents are present and checked. Record Dean approval, request missing documents, decline, or forward to the Director. Director routing is a staff choice; the demo does not invent institutional approval thresholds.
- Record the Director decision with a reference. For requests requiring paper signatures, upload and check the signed copy before recording the signature and handing off. General IOMs can be returned to the branch; purchasing requests go to Purchase and reimbursements to Finance.
- Record Finance payment or Purchase completion with a confirmation reference. The application records a handoff/confirmation; it does **not** send email, create a legal electronic signature, execute a purchase or transfer funds.
- **Seed funds** shows allotted, spent, committed and available money for each faculty account. Approved/routed requests reserve funds; Finance confirmation replaces that reservation with a ledger expense. Duplicate settlement and overdrawing are rejected. All terms share the same funding-year accounts. Create an account for a newly added faculty member, or edit an allotment without reducing it below expenditure and commitments.
- Copy follow-up text, print a file cover sheet and export the register as CSV. Search and filter by branch, source and workflow stage. Each file retains its document versions and decision/routing history.

All new records, documents and decisions are saved to SQLite. Successful actions provide Undo; the table browser can also undo the most recent change. The native dialogs are keyboard accessible. All sample documents explicitly say fictional demo; they are not fabricated official bills or signatures.

Existing databases migrate to **schema version 3** without replacing existing faculty/course/project records. A pre-redesign backup is in `database/backups/before-approval-inbox.sqlite`. Immutable file contents are stored once and excluded from Undo snapshots; document metadata/version history is transactional. The table inspector shows file metadata without dumping the encoded attachment body. Local unauthenticated storage is for prototype testing only.

## Add, edit and delete records

Select **Faculty workload** in the navigation rail, then **Manage records** in the action row, or open http://localhost:5173/?manage=faculty. The dialog has **Faculty**, **Courses** and **Research projects** tabs. Search, choose a record to edit, or use Add. Save changes writes to SQLite immediately; the board, pipeline and counters refresh from the saved data.

- **Faculty:** add a name, department and research hours; initials are generated. New faculty receive a workload in every term and start with no teaching assignments. Profile name/department edits apply globally; research-hour edits apply only to the selected term. Teaching hours are calculated from courses.
- **Courses:** edit title, department and programme globally. Add, edit or remove teaching sections for the selected term, including faculty, hours and section names. The form previews the resulting load. Existing section IDs retain their timetable sessions. Assignments that exceed available research capacity are rejected; reduce hours or update the faculty’s research capacity first.
- **Research projects:** manage all projects in the selected term, including those outside the pipeline. Edit title, owner, stage, research area, due date and pipeline visibility.

Every deletion opens an impact preview and requires a second confirmation. Course deletion removes its assignments and sessions across all terms and returns teaching hours to research capacity. Faculty deletion removes workloads, assignments, sessions and leave requests; courses stay in the catalogue. If that faculty leads projects or supervises scholars, choose a replacement before deletion. Publications remain, preserving the author’s name even when the faculty profile is deleted. Project deletion removes memberships, grants, approvals and linked deadlines; publications and scholars remain with the project link cleared. All these changes are transactional and undoable through **Undo latest change** in the manager or database browser.

Closing a form without saving discards its edits. Another browser’s saved changes cannot silently overwrite an open form: a stale editor must reload the record before it can save again. **Edit faculty profile** in the faculty drawer and **Edit** on pipeline cards open the matching form directly.

Existing databases migrate automatically through schema versions 2 and 3 without reseeding. A pre-migration copy of this workspace’s database is stored in `database/backups/before-record-management.sqlite`. Existing Undo snapshots remain compatible.

## See every table

Open http://localhost:5173/?database=1 directly, or click **View database · 32 tables** in the dashboard footer, use the command palette's **View database** command, or select Settings in the rail. The same-screen dialog shows:

- Every table and its live row count.
- Column names, SQLite types, primary keys and foreign-key relationships.
- Actual stored rows, paginated at 25 rows per page.
- A downloadable SQL schema.
- Undo for the most recent change, including changes made before a browser reload.

CLI alternatives:

```sh
npm run db:tables
npm run db:export
```

These create `artifacts/database-schema.md` and, with export, `artifacts/database-tables.json`. The SQL migration is in `backend/migrations/001_schema.sql`. A consistent SQLite snapshot is also included at `artifacts/research-desk.sqlite`; the running app uses the separate live file in `database/`.

The original 25 tables are `schema_migrations`, `institutions`, `departments`, `faculty`, `academic_terms`, `faculty_workloads`, `courses`, `teaching_assignments`, `rooms`, `timetable_sessions`, `research_stages`, `research_projects`, `project_members`, `publications`, `funding_agencies`, `grants`, `phd_scholars`, `leave_requests`, `approvals`, `deadlines`, `alerts`, `rebalance_plans`, `rebalance_moves`, `activity_log`, and `app_settings`.

The approval workflow adds seven tables: `office_units`, `office_requests`, `office_files`, `office_documents`, `office_events`, `seed_accounts`, and `seed_ledger`. There are 32 tables in total, with 12 fictional office requests per term. The legacy `approvals` table remains for research leave/ethics/grant records; the new document workflow uses `office_requests`.

The initial database has ten faculty, two independent academic terms, 26 teaching assignments, 50 research projects across both terms, 68 publications (38 in the first term's reference year; 30 in the previous year), 14 approvals, and linked grant and scholar records. The pipeline shows six selected projects per term; the active-project figure counts all 24 active projects in that term. Counters come from database queries.

## What is persisted

Course assignments, teaching/research hours, project creation and stages, leave decisions, timetable resolution, demo alerts, rebalance plans, theme and selected term are stored in SQLite. Reloading the browser or restarting the server keeps them. Filters, open dialogs, Motion lab speed and reduced-motion controls are temporary UI preferences.

Rebalance, course assignment, leave approval, project changes, clash resolution and Undo run in transactions. Assignment hours and workload totals remain consistent. Leave approval uses a real pending request and its stored release hours. Clash resolution checks for both room and faculty conflicts. A plan cannot overload a proposed recipient.

Writes include the last loaded revision. A stale request receives HTTP 409 and the dashboard loads the latest data rather than overwriting it. Undo reverses only the most recent business change; undo newer changes first using the table browser. The activity log records changes and Undo events. Each undoable entry retains a pre-change snapshot; this is deliberately simple for this small local demo.

The API validates IDs, types, title lengths, teaching hours and stages. SQLite enforces references and constraints. The table browser is read-only and allowlists table names; it does not accept arbitrary SQL. No generic database-edit endpoint is exposed.

## Approval API

`GET /api/dashboard` includes the office register, document metadata, history and account balances. `GET /api/office/documents/:id` downloads an original file. All office POST requests include `termId` and `expectedVersion`:

- `/api/office/intake`: register a request (and optional email text).
- `/api/office/upload/:requestId`, `/api/office/check/:requestId`: add/replace/check a document.
- `/api/office/:action/:requestId`: `ready`, `approve`, `director`, `directorApprove`, `directorReturn`, `signature`, `finance`, `purchase`, `complete`, `file`, `return`, `decline`.
- `/api/office/account`: create a faculty seed account; `/api/office/allot/:accountId`: edit the allotment.

Transitions validate current stage, supporting documents, references, Director approval and funds inside the same transaction. Every change uses the shared revision check and Undo mechanism.

## API

| Method | Endpoint                              | Purpose                                       |
| ------ | ------------------------------------- | --------------------------------------------- |
| GET    | `/api/health`                         | Backend/database health                       |
| GET    | `/api/dashboard?term=1`               | Joined dashboard state, counters and revision |
| GET    | `/api/database/tables`                | All tables, counts, columns and relationships |
| GET    | `/api/database/tables/faculty?page=1` | Paginated stored rows                         |
| GET    | `/api/database/schema`                | SQL schema download                           |
| POST   | `/api/plans/apply`                    | Apply compatible course moves                 |
| POST   | `/api/courses/assign`                 | Add supplementary fictional teaching          |
| POST   | `/api/leave/approve`                  | Approve an existing pending leave request     |
| POST   | `/api/projects`                       | Create a project and lead membership          |
| POST   | `/api/projects/:id/stage`             | Change a research stage                       |
| POST   | `/api/timetable/resolve`              | Move the clashing session to a free slot      |
| POST   | `/api/undo`                           | Undo the latest business operation            |
| POST   | `/api/demo`                           | Trigger a fictional alert or timetable clash  |
| POST   | `/api/settings`                       | Save selected term or theme                   |

Record-management API:

| Method | Endpoint                          | Purpose                                            |
| ------ | --------------------------------- | -------------------------------------------------- |
| GET    | `/api/records?term=1`             | Editable catalogue, revision and dependency counts |
| POST   | `/api/records/faculty`            | Add faculty and term workloads                     |
| POST   | `/api/records/courses`            | Add a course and teaching sections                 |
| POST   | `/api/records/projects`           | Add a project with full metadata                   |
| POST   | `/api/records/:entity/:id/update` | Edit a faculty, course or project record           |
| POST   | `/api/records/:entity/:id/delete` | Confirm deletion and handle linked records         |

Record-management writes additionally include `recordsVersion` from `/api/records`, and deletes require `confirmed: true`. Linked faculty deletion also supplies `replacementId` when project ownership or scholar supervision must be reassigned.

Business-write bodies include `termId` and `expectedVersion`; the dashboard response provides the current `version`. Example assignment body: `{"termId":1,"expectedVersion":0,"facultyId":8,"hours":12}`. Settings use `{"theme":"dark"}` or `{"termId":2}`.

## Verification

```sh
npm run build
npm run test:backend
npm run test:ui
node tests/browser/persistence.mjs
node tests/browser/records-ui.mjs
```

Backend tests cover schema integrity, seed counts, disk persistence, atomic mutations, term isolation, capacity checks, stale-write rejection, safe Undo, pagination and HTTP validation. Browser tests use an isolated temporary database, leaving your saved database untouched. They check the dashboard at 360, 390, 1024, 1440 and 1920 px in both themes. Persistence checks reload the browser, inspect all tables, test pagination and audit the inspector in light, dark and mobile layouts.

Browser scripts use macOS Google Chrome by default; set `CHROME_PATH` for another Chromium executable. `node tests/browser/quality.mjs` collects automated WCAG A/AA results and a Chrome DevTools performance trace. `node scripts/record.mjs` records the motion demonstration; video recording needs `npx playwright install ffmpeg` once. Current test and screenshot artifacts are in `artifacts/`.

## Identity and code

The exact user-supplied logo is in `frontend/public/assets/iiml-logo.webp`; it is displayed with `object-fit: contain` and is never cropped, stretched or recoloured. All colours and fonts remain **TEMP** stand-ins in `frontend/src/styles/tokens.css`. Google Fonts have system-font fallbacks.

- `backend/records.mjs`: validated record CRUD, linked-record handling and workload recalculation.
- `frontend/src/components/RecordsManager.tsx`: faculty, course and project forms, search and deletion previews.
- `backend/db.mjs`: database lifecycle, read models, validation and transactional operations.
- `backend/http.mjs`: JSON API and local production server.
- `backend/vite-plugin.mjs`: same-origin API integration for Vite development/preview.
- `backend/seed.mjs`: fictional seed records, using `backend/fixtures/demo-data.mjs`.
- `frontend/src/api.ts`: typed browser API client.
- `frontend/src/components/DatabaseInspector.tsx`: read-only table browser.
- `frontend/src/styles/motion.ts`: shared timings, spring settings and graceful View Transitions handling.
- `frontend/src/components/`: reusable dashboard surfaces and interactions.

No extra product pages have been added. Publications, grants and scholar navigation opens the database inspector until dedicated screens are implemented.

Next screens: **Faculty capacity planner** and **Research approvals workspace**.

## Approval desk verification

`npm run test:backend` runs 30 backend tests, including missing-proof gates, document replacement, signature gates, Director routing, seed-fund reservations and settlement, Undo, file roundtrips and stale revisions. `node tests/browser/office-ui.mjs` runs the approval browser flow plus 1440/1024/390 light/dark layout and accessibility checks. `node scripts/office-motion.mjs` captures a short motion walkthrough using a disposable database. Existing `npm run test:records` verifies faculty/course/project CRUD. Tests do not modify the live database. Screenshots and recording are under `artifacts/`.

`node scripts/office-performance.mjs` records filtering, file selection and theme reveal in Chrome. The sampled run had median/p95 frame intervals of 16.7 ms and no intervals above 34 ms; this is a local headless sample, not a guarantee across devices. Open `artifacts/approval-performance-trace.json` in Chrome Performance to inspect it.
