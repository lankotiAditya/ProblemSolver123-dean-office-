import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { serverConfig } from "../../backend/config.mjs";
import { openDatabase } from "../../backend/db.mjs";
import { createAppServer } from "../../backend/http.mjs";

test("deployment config accepts explicit host/origins and rejects malformed settings", () => {
  assert.deepEqual(serverConfig({}), {
    host: "127.0.0.1",
    port: 3001,
    publicOrigins: [],
  });
  const config = serverConfig({
    HOST: "0.0.0.0",
    PORT: "10000",
    PUBLIC_ORIGIN: "https://dean.example.com",
    RENDER_EXTERNAL_URL: "https://dean.onrender.com",
  });
  assert.equal(config.host, "0.0.0.0");
  assert.equal(config.port, 10000);
  assert.deepEqual(config.publicOrigins, [
    "https://dean.example.com",
    "https://dean.onrender.com",
  ]);
  for (const value of [
    "ftp://example.com",
    "https://example.com/path",
    "https://user:secret@example.com",
    "https://example.com?token=test",
  ])
    assert.throws(() => serverConfig({ PUBLIC_ORIGIN: value }));
  for (const value of ["abc", "-1", "0", "65536", "12.5"])
    assert.throws(() => serverConfig({ PORT: value }), /PORT/);
});

test("HTTPS deployment permits same-origin writes behind a proxy and blocks untrusted hosts/origins", async (t) => {
  const db = openDatabase(":memory:");
  const server = createAppServer(db, {
    publicOrigins: ["https://dean.onrender.com", "https://dean.example.com"],
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(async () => {
    await new Promise((r) => server.close(r));
    db.close();
  });
  const call = (path, headers = {}, payload) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: "127.0.0.1",
          port: server.address().port,
          path,
          method: payload ? "POST" : "GET",
          headers: {
            ...headers,
            ...(payload ? { "Content-Type": "application/json" } : {}),
          },
        },
        (res) => {
          let text = "";
          res.on("data", (b) => (text += b));
          res.on("end", () =>
            resolve({ status: res.statusCode, body: JSON.parse(text) }),
          );
        },
      );
      req.on("error", reject);
      req.end(payload ? JSON.stringify(payload) : undefined);
    });
  assert.equal(
    (await call("/api/health", { Host: "dean.onrender.com" })).status,
    200,
  );
  assert.equal(
    (
      await call("/api/dashboard", {
        Host: "dean.example.com",
        Origin: "https://dean.example.com",
      })
    ).status,
    200,
  );
  const saved = await call(
    "/api/settings",
    { Host: "dean.onrender.com", Origin: "https://dean.onrender.com" },
    { theme: "dark" },
  );
  assert.equal(saved.status, 200);
  assert.equal(
    db.prepare("SELECT value FROM app_settings WHERE key='theme'").get().value,
    "dark",
  );
  assert.equal(
    (
      await call(
        "/api/settings",
        { Host: "dean.onrender.com", Origin: "https://attacker.example" },
        { theme: "light" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/api/settings",
        { Host: "dean.onrender.com", Origin: "http://dean.onrender.com" },
        { theme: "light" },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/api/settings",
        {
          Host: "attacker.example",
          "X-Forwarded-Host": "dean.onrender.com",
          Origin: "https://attacker.example",
        },
        { theme: "light" },
      )
    ).status,
    403,
  );
  assert.equal(
    (await call("/api/health", { Host: "dean.onrender.com.attacker.example" }))
      .status,
    403,
  );
  assert.equal(
    db.prepare("SELECT value FROM app_settings WHERE key='theme'").get().value,
    "dark",
  );
});
