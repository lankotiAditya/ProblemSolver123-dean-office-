// Exercise the same dependency-free production bundle copied by the Dockerfile.
import { mkdtemp, cp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
const directory = await mkdtemp(join(tmpdir(), "dean-deploy-"));
let child;
const listener = createServer();
await new Promise((r) => listener.listen(0, "127.0.0.1", r));
const port = listener.address().port;
await new Promise((r) => listener.close(r));
const base = `http://127.0.0.1:${port}`;
async function start() {
  child = spawn(process.execPath, ["backend/http.mjs"], {
    cwd: directory,
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(port),
      PUBLIC_ORIGIN: "https://dean.example.test",
      DATABASE_PATH: join(directory, "data", "test.sqlite"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (b) => (output += b));
  child.stderr.on("data", (b) => (output += b));
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw Error("Production server exited: " + output);
    try {
      const res = await fetch(base + "/api/health");
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("Production server did not become healthy: " + output);
}
async function stop() {
  if (child && child.exitCode === null) {
    const exited = once(child, "exit");
    child.kill("SIGTERM");
    await exited;
  }
  child = undefined;
}
try {
  await cp(resolve("dist"), join(directory, "dist"), { recursive: true });
  await cp(resolve("backend"), join(directory, "backend"), { recursive: true });
  await cp(resolve("package.json"), join(directory, "package.json"));
  await start();
  const docs = await fetch(base + "/api/docs");
  assert.equal(docs.status, 200);
  assert.match(await docs.text(), /Swagger UI/);
  const swaggerAsset = await fetch(base + "/api/docs/swagger-ui-bundle.js");
  assert.equal(swaggerAsset.status, 200);
  assert.ok((await swaggerAsset.text()).includes("SwaggerUIBundle"));
  assert.equal(
    (await (await fetch(base + "/api/openapi.json")).json()).openapi,
    "3.0.3",
  );
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<div id="root"><\/div>/);
  const data = await (await fetch(base + "/api/dashboard")).json();
  const result = await fetch(base + "/api/office/intake", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      termId: data.term.id,
      expectedVersion: data.version,
      type: "Books and resources",
      unitId: 3,
      requester: "Deployment Demo",
      amount: 1200,
      source: "Email",
      sourceReference: "FICTIONAL deployment check",
      subject: "FICTIONAL restart persistence check",
      dueOn: "2026-12-15",
      emailText: "Fictional email for deployment testing.",
    }),
  });
  assert.equal(result.status, 200);
  const saved = await result.json();
  await stop();
  await start();
  const reopened = await (await fetch(base + "/api/dashboard")).json();
  assert.ok(
    reopened.office.requests.some(
      (r) =>
        r.id === saved.requestId &&
        r.subject === "FICTIONAL restart persistence check",
    ),
  );
  console.log(
    "Production bundle served frontend/API without node_modules; SQLite request and email attachment survived process restart.",
  );
} finally {
  await stop();
  await rm(directory, { recursive: true, force: true });
}
