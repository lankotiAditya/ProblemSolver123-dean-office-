import { test } from "node:test";
import assert from "node:assert/strict";
import SwaggerParser from "@apidevtools/swagger-parser";
import { openapi } from "../../backend/docs/openapi.mjs";
import { testServer } from "../helpers/test-server.mjs";

test("OpenAPI contract validates with unique operation IDs and explicit workflow schemas", async () => {
  await SwaggerParser.validate(structuredClone(openapi));
  const operations = Object.values(openapi.paths).flatMap((path) =>
    Object.values(path),
  );
  assert.equal(
    new Set(operations.map((o) => o.operationId)).size,
    operations.length,
  );
  for (const [path, item] of Object.entries(openapi.paths))
    for (const operation of Object.values(item)) {
      for (const name of [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]))
        assert.ok(
          operation.parameters.some(
            (p) => p.name === name && p.in === "path" && p.required,
          ),
          path,
        );
      if (operation.requestBody && path !== "/api/settings")
        assert.ok(
          operation.requestBody.content[
            "application/json"
          ].schema.required.includes("expectedVersion"),
          path,
        );
    }
  assert.ok(
    openapi.paths["/api/office/signature/{id}"].post.description.includes(
      "Signed copy",
    ),
  );
  assert.ok(
    openapi.paths["/api/office/upload/{id}"].post.requestBody.content[
      "application/json"
    ].schema.properties.content.format === "byte",
  );
});

test("Swagger UI/spec/assets are self-hosted, read-only on access and retain host protections", async (t) => {
  const fixture = await testServer();
  t.after(() => fixture.close());
  const before = fixture.db
    .prepare("SELECT count(*) n FROM activity_log")
    .get().n;
  for (const path of ["/api/docs", "/api/docs/"]) {
    const response = await fetch(fixture.base + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.match(
      response.headers.get("content-security-policy"),
      /connect-src 'self'/,
    );
    const html = await response.text();
    assert.match(html, /swagger-ui-bundle.js/);
    assert.ok(!html.includes("https://"));
  }
  const spec = await (await fetch(fixture.base + "/api/openapi.json")).json();
  await SwaggerParser.validate(spec);
  assert.equal(spec.info.title, openapi.info.title);
  const init = await (await fetch(fixture.base + "/api/docs/init.js")).text();
  assert.match(init, /validatorUrl:null/);
  assert.match(init, /url:'\/api\/openapi.json'/);
  for (const asset of ["swagger-ui.css", "swagger-ui-bundle.js"]) {
    const r = await fetch(fixture.base + "/api/docs/" + asset);
    assert.equal(r.status, 200);
    assert.ok((await r.arrayBuffer()).byteLength > 1000);
  }
  assert.equal(
    (await fetch(fixture.base + "/api/docs/missing.js")).status,
    404,
  );
  assert.equal(
    (
      await fetch(fixture.base + "/api/openapi.json", {
        headers: { Origin: "https://unrelated.example" },
      })
    ).status,
    403,
  );
  assert.equal(
    fixture.db.prepare("SELECT count(*) n FROM activity_log").get().n,
    before,
  );
});

test("documented intake and record examples execute against the current version", async (t) => {
  const fixture = await testServer();
  t.after(() => fixture.close());
  async function execute(path, definition) {
    const dashboard = await (
      await fetch(fixture.base + "/api/dashboard")
    ).json();
    const body = {
      ...definition.requestBody.content["application/json"].example,
      termId: dashboard.term.id,
      expectedVersion: dashboard.version,
    };
    if ("recordsVersion" in body) body.recordsVersion = dashboard.version;
    const response = await fetch(fixture.base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, 200, JSON.stringify(data));
    return data;
  }
  const intake = await execute(
    "/api/office/intake",
    openapi.paths["/api/office/intake"].post,
  );
  assert.ok(
    intake.office.requests.some(
      (r) =>
        r.id === intake.requestId &&
        r.documents[0].filename === "email-body.txt",
    ),
  );
  const created = await execute(
    "/api/records/faculty",
    openapi.paths["/api/records/faculty"].post,
  );
  assert.ok(created.people.some((p) => p.name === "Dr. Swagger Demo"));
  const stale = {
    ...openapi.paths["/api/office/intake"].post.requestBody.content[
      "application/json"
    ].example,
  };
  const response = await fetch(fixture.base + "/api/office/intake", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(stale),
  });
  assert.equal(response.status, 409);
});
