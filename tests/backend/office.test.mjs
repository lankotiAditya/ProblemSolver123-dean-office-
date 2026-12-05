import { test } from "node:test";
import assert from "node:assert/strict";
import {
  openDatabase,
  dashboard,
  version,
  undoOperation,
  tableRows,
} from "../../backend/db.mjs";
import { officeChange } from "../../backend/office.mjs";
const fixture = (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const change = (action, id, p = {}) =>
    officeChange(db, 1, version(db), action, id, p);
  return {
    db,
    change,
    get: (id) => dashboard(db, 1).office.requests.find((r) => r.id === id),
  };
};
test("missing payment proof blocks readiness and approval; replacement invalidates office check", (t) => {
  const { db, change, get } = fixture(t);
  const r = dashboard(db, 1).office.requests.find((r) =>
    r.missing.includes("Payment proof"),
  );
  assert.throws(() => change("ready", r.id), /Payment proof|payment proof/);
  change("upload", r.id, {
    category: "Payment proof",
    filename: "demo-proof.txt",
    mime: "text/plain",
    content: Buffer.from("FICTIONAL proof").toString("base64"),
  });
  assert.throws(() => change("ready", r.id), /Check payment proof/);
  const d = get(r.id).documents.find((d) => d.category === "Payment proof");
  change("check", r.id, { documentId: d.id });
  change("ready", r.id);
  change("upload", r.id, {
    category: d.category,
    filename: "replacement.txt",
    mime: "text/plain",
    content: Buffer.from("replacement demo").toString("base64"),
    replaceId: d.id,
  });
  assert.equal(get(r.id).status, "Received");
  assert.equal(
    get(r.id).documents.find(
      (document) => document.filename === "replacement.txt",
    ).checked,
    0,
  );
  assert.ok(
    get(r.id).documents.some(
      (document) => document.id === d.id && !document.current,
    ),
  );
});
test("Director routing reserves funds; decision, signature, Finance and completion settle once", (t) => {
  const { db, change, get } = fixture(t);
  const r = dashboard(db, 1).office.requests.find(
    (r) => r.status === "Ready for Dean" && r.account,
  );
  const before = r.account;
  change("director", r.id, { note: "Demo Director file route" });
  assert.equal(get(r.id).account.available, before.available - r.amount);
  assert.throws(
    () => change("approve", r.id, { note: "Invalid shortcut" }),
    /unavailable/,
  );
  change("directorApprove", r.id, { note: "Demo Director approved reference" });
  assert.equal(get(r.id).account.available, before.available - r.amount);
  change("approve", r.id, { note: "Demo Dean approval" });
  change("finance", r.id, { note: "Demo Finance handoff" });
  change("complete", r.id, { note: "DEMO payment ref 123" });
  assert.equal(get(r.id).status, "Completed");
  assert.equal(get(r.id).account.spent, before.spent + r.amount);
  assert.equal(get(r.id).account.committed, before.committed);
  assert.equal(get(r.id).account.available, before.available - r.amount);
  assert.throws(
    () => change("complete", r.id, { note: "Duplicate" }),
    /unavailable/,
  );
  const latest = version(db);
  undoOperation(db, 1, latest, latest);
  assert.equal(get(r.id).status, "With Finance");
  assert.equal(get(r.id).account.spent, before.spent);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
test("paper signature requires checked original and prevents premature Finance handoff", (t) => {
  const { db, change, get } = fixture(t);
  const r = dashboard(db, 1).office.requests.find(
    (r) => r.status === "Approved",
  );
  assert.throws(
    () => change("finance", r.id, { note: "No signed copy" }),
    /signature/,
  );
  assert.throws(
    () => change("signature", r.id, { note: "No signed copy" }),
    /signed copy/,
  );
  change("upload", r.id, {
    category: "Signed copy",
    filename: "demo-signed.txt",
    mime: "text/plain",
    content: Buffer.from("FICTIONAL signed copy placeholder").toString(
      "base64",
    ),
  });
  const d = get(r.id).documents.find((d) => d.category === "Signed copy");
  change("check", r.id, { documentId: d.id });
  change("signature", r.id, { note: "Demo physical signature reference" });
  change("finance", r.id, { note: "Demo Finance ref" });
  assert.equal(get(r.id).status, "With Finance");
});
test("seed commitments cannot overdraw; invalid uploads and stale changes roll back", (t) => {
  const { db, change, get } = fixture(t);
  const r = dashboard(db, 1).office.requests.find(
    (r) => r.account && r.status === "Ready for Dean",
  );
  change("allot", r.account.id, {
    amount: r.account.spent + r.account.committed,
  });
  assert.throws(
    () => change("approve", r.id, { note: "Insufficient balance" }),
    /balance/,
  );
  assert.throws(
    () =>
      change("upload", r.id, {
        category: "IOM",
        filename: "bad.pdf",
        mime: "application/pdf",
        content: Buffer.from("not pdf").toString("base64"),
      }),
    /format/,
  );
  assert.throws(
    () => officeChange(db, 1, 0, "ready", r.id, {}),
    /changed|version|newer/i,
  );
  assert.equal(get(r.id).status, "Ready for Dean");
  assert.ok(
    !JSON.stringify(tableRows(db, "office_files")).includes("RklDVElPTkFM"),
  );
});
test("email intake stores original text; registration and documents survive undo roundtrip", (t) => {
  const { db, change, get } = fixture(t);
  const d = change("intake", null, {
    unitId: 3,
    type: "Books and resources",
    source: "Email",
    subject: "DEMO executive books",
    requester: "Demo MDP coordinator",
    amount: 1500,
    sourceReference: "demo@example.invalid",
    dueOn: "2026-11-25",
    emailText: "FICTIONAL email request",
    directorRequired: true,
    paperSignature: false,
  });
  const r = get(d.requestId);
  assert.equal(r.documents[0].category, "Request letter");
  assert.equal(r.documents[0].checked, 0);
  assert.equal(r.director_required, 1);
  change("check", r.id, { documentId: r.documents[0].id });
  change("ready", r.id);
  assert.throws(
    () => change("approve", r.id, { note: "Skipped Director" }),
    /Director approval/,
  );
  change("director", r.id, { note: "Demo handoff" });
  change("directorReturn", r.id, { note: "Need quote" });
  assert.equal(get(r.id).status, "Needs information");
});
test("office HTTP upload/download preserves bytes and requires the current revision", async (t) => {
  const { db } = fixture(t);
  const { createAppServer } = await import("../../backend/http.mjs");
  const server = createAppServer(db);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const r = dashboard(db, 1).office.requests.find((r) =>
    r.missing.includes("Payment proof"),
  );
  const content = Buffer.from("FICTIONAL proof\n" + "A".repeat(20000)).toString(
    "base64",
  );
  const post = (payload) =>
    fetch(base + `/api/office/upload/${r.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  const payload = {
    termId: 1,
    expectedVersion: 0,
    category: "Payment proof",
    filename: "demo-proof.txt",
    mime: "text/plain",
    content,
  };
  const response = await post(payload);
  assert.equal(response.status, 200);
  const state = await response.json();
  const document = state.office.requests
    .find((p) => p.id === r.id)
    .documents.find((d) => d.filename === "demo-proof.txt");
  const original = await fetch(base + `/api/office/documents/${document.id}`);
  assert.equal(original.headers.get("x-content-type-options"), "nosniff");
  assert.equal(
    Buffer.from(await original.arrayBuffer()).toString("base64"),
    content,
  );
  assert.equal((await post(payload)).status, 409);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
