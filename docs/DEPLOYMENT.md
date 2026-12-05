# Publish the app from GitHub

## Free GitHub Pages demo (recommended for sharing)

The public deployment fork is `Abhinav-Datta/dean-office-demo`. The Pages workflow runs only in that fork, so it does not attempt to change the shared repository owner’s hosting settings. Set the fork’s repository Settings → Pages → Source to **GitHub Actions**. The `pages.yml` workflow builds the browser demo and publishes the link. No hosting signup or installation is required for viewers. SQLite runs in each visitor’s browser; records and uploads are isolated per browser and persist in IndexedDB until browser data is cleared or the visitor uses Reset my demo. The regular Node backend and its Swagger UI remain available for development; the static demo has no hosted API or shared server database.


Repository: https://github.com/lankotiAditya/ProblemSolver123-dean-office-

GitHub stores the source and collaboration history. The Node server and shared SQLite database run on Render or another Node/Docker host. GitHub Pages is static hosting and cannot run this app's API.

## Free Render demo Blueprint

1. Push this project's source files to the repository's `main` branch. Keep `render.yaml`, `.github/`, the SQL migrations and `frontend/public/assets/iiml-logo.webp` in the repository. Do not upload the ZIP as a single file.
2. Sign in at https://dashboard.render.com, choose **New → Blueprint**, connect GitHub and select the repository.
3. Render detects `render.yaml`. Confirm **Free** is selected and there is **no persistent disk**. The included configuration creates no paid resources. Stop if the dashboard requires a paid upgrade or payment.
4. Deploy. The build runs `npm ci --include=dev && npm run build`; startup runs `npm start`. The service binds to `0.0.0.0` on Render's `PORT`.
5. Open the `https://…onrender.com` URL from the service dashboard. `/api/health` should return `ok: true`. Send the URL to your friends.
6. In GitHub, open **Settings → Collaborators**, invite your friends, and use branches/pull requests for changes. Connected main-branch pushes redeploy the app according to Render's auto-deploy setting.

Render provides `RENDER_EXTERNAL_URL`; the API uses it for hostname and HTTPS origin validation. If you add a custom domain, set `PUBLIC_ORIGIN` to its full HTTPS origin, without a path. The Render domain remains allowed. Do not disable origin validation or configure a wildcard.

All users of the live demo share `/tmp/dean-office-demo/research-desk.sqlite` while the process is running. The free service sleeps after 15 minutes of inactivity and can take about one minute to wake. **SQLite data and uploads are lost on sleep, restart or deployment**, and the next start seeds fresh fictional demo records. Local database contents and attachments are not uploaded. This is a viewing/demo link, not durable shared storage. Free-tier usage limits also apply.

For a separate durable deployment, use a paid service with a persistent disk, set `DATABASE_PATH` to a file under the disk mount (for example `/var/data/research-desk.sqlite`), and maintain backups. This is optional and not part of the free configuration.

The prototype has no authentication. Anyone who knows the URL can edit its fictional records, download its uploaded demo documents and inspect its database tables. This deployment is for collaborating on the prototype, not for processing real institutional records.

## Other Node hosts

- Node.js 24 or newer.
- Build: `npm ci --include=dev && npm run build`.
- Start: `npm start`.
- Set `HOST=0.0.0.0`, the host's `PORT`, `PUBLIC_ORIGIN=https://your-domain.example` and `DATABASE_PATH` to a file inside a persistent volume.
- Serve the frontend and API at the same origin. A TLS reverse proxy is expected in production.
- Keep one Node process/instance for this SQLite deployment.

`npm start` reads environment variables supplied by the host or shell. `.env.example` documents them; `.env` is not loaded automatically.

## Docker

```sh
docker build -t dean-office .
docker volume create dean-office-data
docker run --rm -p 3001:3001 \
  -e PUBLIC_ORIGIN=http://localhost:3001 \
  -v dean-office-data:/data dean-office
```

Open http://localhost:3001. An external host should terminate HTTPS and set its real `PUBLIC_ORIGIN`. Reuse the named volume on container replacement. If you use a bind mount, ensure it is writable by the container's `node` user.

## Production bundle check

After `npm run build`, run `npm run test:deployment`. It copies the production server, built frontend and backend seed fixtures into a temporary directory without node_modules, starts the server, registers a fictional request, restarts the process and verifies the record remains. This does not touch the live database. The GitHub workflow runs this check too. Docker image execution itself still requires a Docker installation.

## Verify a deployment

Open the live site, register a clearly fictional request, reload it and confirm the request remains. Check an attachment upload/download. On the free demo, a sleep/restart/redeploy intentionally resets that request. For a separately configured durable host, restart it and confirm the request remains; if it disappears there, fix its volume path. You can undo the test operation using the app's existing Undo action.

References: https://render.com/docs/blueprint-spec, https://render.com/docs/disks, https://render.com/docs/environment-variables, https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site.
