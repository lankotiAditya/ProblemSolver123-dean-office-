# Working together

Use Node.js 24 and npm. Clone the repository, run `npm ci`, then `npm run dev`. Open http://127.0.0.1:5173. Each developer gets a separate local SQLite database on first start. The hosted app has one shared database on its persistent disk; Git does not synchronize database contents.

1. Pull the latest main branch: `git switch main`, then `git pull`.
2. Create a branch: `git switch -c feature/your-change`.
3. Make a focused change. Keep styling tokens in `frontend/src/styles/tokens.css` and motion values in `frontend/src/styles/motion.ts`.
4. Run `npm run test:backend` and `npm run build`. For approval workflows, run `npm run test:office` after the build (requires Chrome; `CHROME_PATH` can select Chromium).
5. Commit and push your branch, then open a pull request into main. Ask a friend to review it before merging.

The GitHub workflow builds the app and runs the backend tests for pull requests and main. Set branch protection on main to require this check and one review if you want GitHub to enforce the process. Render deploys the connected main branch; configure its auto-deploy setting to wait for CI checks if desired.

Never commit `.env`, API keys, database files, exported documents, interview recordings or `node_modules`. `.gitignore` excludes them. Share a fresh fictional test case rather than your local database. Use additive numbered SQL migrations for schema changes; never edit a migration that teammates have already applied.

This is an unauthenticated prototype with fictional data. Everyone with the live URL can read and change its demo register. Plan authentication, individual identities and access controls before using real institutional documents.

## Where changes belong

Put React components, browser API types and styles in `frontend/`. Put API routes, SQLite migrations, seed fixtures and business rules in `backend/`. Put automated checks in `tests/backend/`, `tests/browser/` or `tests/deployment/`; shared fixtures belong in `tests/helpers/`. Keep all npm commands at the repository root. Production backend code must not import frontend source or test helpers.
