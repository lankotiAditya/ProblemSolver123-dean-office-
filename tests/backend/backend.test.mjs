import { records, manageRecord } from "../../backend/records.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  openDatabase,
  dashboard,
  tables,
  tableRows,
  applyPlan,
  assignCourse,
  approveLeave,
  addProject,
  moveProject,
  resolveClash,
  undoOperation,
  version,
} from "../../backend/db.mjs";
import { createAppServer } from "../../backend/http.mjs";
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "research-backend-"));
  const path = join(dir, "test.sqlite");
  const db = openDatabase(path);
  t.after(() => {
    try {
      db.close();
    } catch {}
    rmSync(dir, { recursive: true, force: true });
  });
  return { db, path };
}
function consistent(db) {
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  const mismatches = db
    .prepare(
      "SELECT w.faculty_id,w.term_id FROM faculty_workloads w WHERE abs(w.teaching_hours-coalesce((SELECT sum(a.hours) FROM teaching_assignments a WHERE a.faculty_id=w.faculty_id AND a.term_id=w.term_id),0))>0.001",
    )
    .all();
  assert.deepEqual(mismatches, []);
}
test("schema has 32 real tables and truthful, linked seed counts", (t) => {
  const { db } = fixture(t);
  assert.equal(tables(db).length, 32);
  const s = dashboard(db, 1);
  assert.equal(s.people.length, 10);
  assert.equal(s.stats.activeProjects, 24);
  assert.equal(s.stats.publications, 38);
  assert.equal(s.stats.approvals, 7);
  assert.equal(s.stats.approvalsThisWeek, 2);
  assert.equal(s.plan.balanced, 4);
  assert.equal(s.leaveRequests[0].facultyId, 5);
  assert.equal(s.sessions.filter((s) => s.clash).length, 2);
  assert.equal(
    db.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  consistent(db);
});
test("apply persists after closing and reopening, is atomic and isolates terms", (t) => {
  let { db, path } = fixture(t);
  const changed = applyPlan(db, 1, 0);
  assert.equal(changed.plan.balanced, 10);
  assert.equal(changed.people.find((f) => f.id === 8).teaching, 120);
  assert.ok(
    changed.people
      .find((f) => f.id === 8)
      .courses.includes("Business statistics"),
  );
  assert.equal(dashboard(db, 2).plan.balanced, 4);
  assert.throws(
    () => applyPlan(db, 1, changed.version),
    /already been applied/,
  );
  consistent(db);
  db.close();
  db = openDatabase(path);
  assert.equal(dashboard(db, 1).plan.status, "Applied");
  assert.equal(dashboard(db, 1).plan.applied_operation_id, changed.operationId);
  db.close();
});
test("undo restores assignments, projects and loads without overwriting a newer change", (t) => {
  const { db } = fixture(t);
  const plan = applyPlan(db, 1, 0);
  const project = addProject(db, 1, plan.version, {
    facultyId: 8,
    title: "Fictional persistence study",
  });
  assert.throws(
    () => undoOperation(db, 1, project.version, plan.operationId),
    /newer change/,
  );
  const undoProject = undoOperation(
    db,
    1,
    project.version,
    project.operationId,
  );
  assert.equal(undoProject.stats.activeProjects, 24);
  const undone = undoOperation(db, 1, undoProject.version, plan.operationId);
  assert.equal(undone.plan.balanced, 4);
  assert.equal(undone.plan.status, "Proposed");
  consistent(db);
});
test("invalid values and stale versions leave business records unchanged", (t) => {
  const { db } = fixture(t);
  assert.throws(
    () => assignCourse(db, 1, 0, { facultyId: 8, hours: -3 }),
    /Hours/,
  );
  assert.throws(
    () => assignCourse(db, 1, 0, { facultyId: 8, hours: 1.5 }),
    /integer/,
  );
  assert.throws(
    () => assignCourse(db, 1, 0, { facultyId: 999, hours: 12 }),
    /not found/,
  );
  assert.throws(() => moveProject(db, 1, 0, 1, 8), /Stage/);
  assert.throws(() => moveProject(db, 2, 0, 1, 2), /not found/);
  assert.throws(
    () => addProject(db, 1, 0, { facultyId: 8, title: "x" }),
    /3 to 160/,
  );
  assert.equal(version(db), 0);
  const saved = assignCourse(db, 1, 0, { facultyId: 8, hours: 12 });
  assert.throws(() => applyPlan(db, 1, 0), /data changed/);
  assert.equal(version(db), saved.version);
  consistent(db);
});
test("leave approval updates actual assignment hours and pending approvals exactly once", (t) => {
  const { db } = fixture(t);
  const saved = approveLeave(db, 1, 0, { facultyId: 5 });
  assert.equal(saved.people.find((f) => f.id === 5).teaching, 96);
  assert.equal(saved.stats.approvals, 6);
  assert.equal(saved.leaveRequests.length, 0);
  assert.throws(
    () => approveLeave(db, 1, saved.version, { facultyId: 5 }),
    /no pending/,
  );
  const restored = undoOperation(db, 1, saved.version, saved.operationId);
  assert.equal(restored.stats.approvals, 7);
  assert.equal(restored.people.find((f) => f.id === 5).teaching, 120);
  consistent(db);
});
test("clash resolves into a genuinely free slot and project stages persist", (t) => {
  const { db } = fixture(t);
  const resolved = resolveClash(db, 1, 0);
  assert.equal(
    resolved.sessions.some((s) => s.clash),
    false,
  );
  const moved = resolved.sessions.find((s) => s.movable);
  assert.equal(moved.day, 2);
  assert.equal(moved.slot, 1);
  assert.equal(moved.room, "B-204");
  const project = moveProject(db, 1, resolved.version, 1, 4);
  assert.equal(project.projects.find((p) => p.id === 1).stage, 4);
  assert.equal(project.stats.activeProjects, 23);
  consistent(db);
});
test("inspector pagination is bounded and table names are allowlisted", (t) => {
  const { db } = fixture(t);
  assert.equal(tableRows(db, "publications").rows.length, 25);
  assert.equal(tableRows(db, "publications", 3).rows.length, 18);
  assert.throws(() => tableRows(db, "faculty;DROP TABLE faculty"), /not found/);
  assert.throws(() => tableRows(db, "faculty", -1), /Page/);
});
test("HTTP API validates inputs, persists writes, protects local access and reports conflicts", async (t) => {
  const { db } = fixture(t);
  const server = createAppServer(db);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, body, headers = {}) =>
    fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers:
        body === undefined
          ? headers
          : { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  assert.equal((await request("/api/health")).status, 200);
  assert.equal(
    (
      await request("/api/dashboard", undefined, {
        Origin: "https://unrelated.example",
      })
    ).status,
    403,
  );
  const bad = await fetch(base + "/api/plans/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{bad",
  });
  assert.equal(bad.status, 400);
  assert.equal(
    (
      await request("/api/courses/assign", {
        termId: 1,
        expectedVersion: 0,
        facultyId: 8,
        hours: "12",
      })
    ).status,
    400,
  );
  assert.equal(
    (await request("/api/leave/approve", { termId: 1, facultyId: 5 })).status,
    400,
  );
  assert.equal(
    (
      await request("/api/projects", {
        termId: 1,
        expectedVersion: 0,
        facultyId: 8,
        title: "x".repeat(20000),
      })
    ).status,
    413,
  );
  const applied = await request("/api/plans/apply", {
    termId: 1,
    expectedVersion: 0,
  });
  assert.equal(applied.status, 200);
  const state = await applied.json();
  assert.equal(state.plan.balanced, 10);
  assert.equal(
    (await request("/api/plans/apply", { termId: 1, expectedVersion: 0 }))
      .status,
    409,
  );
  const list = await (await request("/api/database/tables")).json();
  assert.equal(list.tables.length, 32);
  const allRows = await (await request("/api/database/tables/faculty")).json();
  assert.equal(allRows.total, 10);
  assert.equal(
    (await request("/api/database/tables/faculty?page=-1")).status,
    400,
  );
  assert.equal((await request("/api/database/tables/not_a_table")).status, 404);
  assert.match(
    await (await request("/api/database/schema")).text(),
    /CREATE TABLE faculty/,
  );
  assert.equal(
    (await request("/api/settings", { theme: "dark", termId: 2 })).status,
    200,
  );
  const second = await (await request("/api/dashboard")).json();
  assert.equal(second.term.id, 2);
  assert.equal(second.theme, "dark");
  assert.equal(second.plan.status, "Proposed");
  consistent(db);
});

test("a later incompatible move rolls back earlier moves in the same plan", (t) => {
  const { db } = fixture(t);
  const assigned = assignCourse(db, 1, 0, { facultyId: 10, hours: 60 });
  const before = dashboard(db, 1);
  assert.equal(before.plan.canApply, false);
  assert.throws(
    () => applyPlan(db, 1, assigned.version),
    /recipient would be overloaded/,
  );
  const after = dashboard(db, 1);
  assert.deepEqual(after.people, before.people);
  assert.equal(after.plan.status, "Proposed");
  assert.equal(after.version, assigned.version);
  consistent(db);
});

function recordWrite(db, entity, action, id, data = {}, term = 1) {
  const rev = version(db);
  return manageRecord(db, term, rev, entity, action, id, {
    ...data,
    recordsVersion: rev,
  });
}
test("faculty create, edit, delete and undo persist across terms with derived initials", (t) => {
  const { db } = fixture(t);
  const added = recordWrite(db, "faculty", "create", null, {
    name: "Dr. Casey Example",
    departmentId: 1,
    research: 120,
  });
  const id = added.recordId;
  assert.equal(added.people.length, 11);
  assert.equal(dashboard(db, 2).people.find((f) => f.id === id).research, 120);
  assert.equal(added.people.find((f) => f.id === id).initials, "CE");
  const edited = recordWrite(db, "faculty", "update", id, {
    name: "Dr. Rowan Demo",
    departmentId: 2,
    research: 96,
  });
  assert.equal(
    edited.people.find((f) => f.id === id).area,
    "Finance & accounting",
  );
  assert.equal(edited.people.find((f) => f.id === id).research, 96);
  assert.equal(dashboard(db, 2).people.find((f) => f.id === id).research, 120);
  const deleted = recordWrite(db, "faculty", "delete", id, { confirmed: true });
  assert.equal(deleted.people.length, 10);
  const restored = undoOperation(db, 1, deleted.version, deleted.operationId);
  assert.equal(restored.people.find((f) => f.id === id).name, "Dr. Rowan Demo");
  consistent(db);
});
test("deleting a linked faculty preserves publication authorship and reassigns research responsibilities", (t) => {
  const { db } = fixture(t);
  const publications = db
    .prepare("SELECT id,title,project_id FROM publications WHERE faculty_id=1")
    .all();
  const before = dashboard(db, 1);
  assert.throws(
    () => recordWrite(db, "faculty", "delete", 1, { confirmed: true }),
    /Replacement faculty/,
  );
  assert.equal(version(db), 0);
  const deleted = recordWrite(db, "faculty", "delete", 1, {
    confirmed: true,
    replacementId: 8,
  });
  assert.equal(deleted.people.length, 9);
  assert.equal(deleted.stats.publications, before.stats.publications);
  assert.equal(deleted.stats.activeProjects, before.stats.activeProjects);
  for (const p of publications) {
    const stored = db
      .prepare("SELECT * FROM publications WHERE id=?")
      .get(p.id);
    assert.equal(stored.author_name, "Dr. Aanya Example");
    assert.equal(stored.faculty_id, null);
    assert.equal(stored.title, p.title);
  }
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM teaching_assignments WHERE faculty_id=1")
      .get().n,
    0,
  );
  assert.equal(
    deleted.sessions.some((s) => s.clash),
    false,
  );
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM phd_scholars WHERE supervisor_id=1")
      .get().n,
    0,
  );
  consistent(db);
  const undone = undoOperation(db, 1, deleted.version, deleted.operationId);
  assert.equal(undone.people.length, 10);
  assert.equal(
    db
      .prepare("SELECT faculty_id FROM publications WHERE id=?")
      .get(publications[0].id).faculty_id,
    1,
  );
  consistent(db);
});
test("course CRUD keeps assignment totals and research capacity consistent", (t) => {
  const { db } = fixture(t);
  const added = recordWrite(db, "courses", "create", null, {
    title: "Fictional field methods",
    departmentId: 1,
    programme: "FPM",
    assignments: [
      { facultyId: 8, hours: 12, section: "A" },
      { facultyId: 9, hours: 8, section: "B" },
    ],
  });
  const id = added.recordId;
  assert.equal(added.people.find((f) => f.id === 8).teaching, 96);
  const original = records(db, 1).courses.find((c) => c.id === id);
  const a = original.assignments.find((a) => a.facultyId === 8);
  db.prepare(
    "INSERT INTO timetable_sessions(assignment_id,room_id,weekday,slot) VALUES(?,2,4,2)",
  ).run(a.id);
  const session = db
    .prepare("SELECT id FROM timetable_sessions WHERE assignment_id=?")
    .get(a.id).id;
  const edited = recordWrite(db, "courses", "update", id, {
    title: "Fictional field methods II",
    departmentId: 2,
    programme: "PGP",
    assignments: [
      { id: a.id, facultyId: 8, hours: 18, section: "B" },
      { facultyId: 5, hours: 6, section: "A" },
    ],
  });
  assert.equal(edited.people.find((f) => f.id === 8).teaching, 102);
  assert.equal(edited.people.find((f) => f.id === 9).teaching, 90);
  assert.equal(edited.people.find((f) => f.id === 5).teaching, 126);
  assert.ok(
    db.prepare("SELECT id FROM timetable_sessions WHERE id=?").get(session),
  );
  assert.equal(dashboard(db, 2).people.find((f) => f.id === 8).teaching, 84);
  consistent(db);
  const deleted = recordWrite(db, "courses", "delete", id, { confirmed: true });
  assert.equal(deleted.people.find((f) => f.id === 8).teaching, 84);
  assert.equal(deleted.people.find((f) => f.id === 5).teaching, 120);
  assert.equal(
    db.prepare("SELECT id FROM timetable_sessions WHERE id=?").get(session),
    undefined,
  );
  assert.equal(
    records(db, 1).courses.some((c) => c.id === id),
    false,
  );
  const restored = undoOperation(db, 1, deleted.version, deleted.operationId);
  assert.equal(restored.people.find((f) => f.id === 8).teaching, 102);
  assert.ok(
    db.prepare("SELECT id FROM timetable_sessions WHERE id=?").get(session),
  );
  consistent(db);
});
test("deleting a seeded course removes sessions and plan moves across every term", (t) => {
  const { db } = fixture(t);
  const course = db
    .prepare("SELECT id FROM courses WHERE title='Decision modelling'")
    .get();
  const result = recordWrite(db, "courses", "delete", course.id, {
    confirmed: true,
  });
  assert.equal(result.people.find((f) => f.id === 1).teaching, 36);
  assert.equal(dashboard(db, 2).people.find((f) => f.id === 1).teaching, 36);
  consistent(db);
  const planCourse = db
    .prepare("SELECT id FROM courses WHERE title='Business statistics'")
    .get();
  recordWrite(db, "courses", "delete", planCourse.id, { confirmed: true });
  assert.equal(dashboard(db, 1).plan.moves.length, 2);
  consistent(db);
});
test("project CRUD edits ownership, dates, stage and pipeline visibility", (t) => {
  const { db } = fixture(t);
  const added = recordWrite(db, "projects", "create", null, {
    title: "Fictional coastal study",
    facultyId: 8,
    stage: 1,
    tag: "Operations",
    dueOn: "2026-12-03",
    featured: 0,
  });
  const id = added.recordId;
  assert.equal(added.stats.activeProjects, 25);
  assert.equal(
    added.projects.some((p) => p.id === id),
    false,
  );
  let project = records(db, 1).projects.find((p) => p.id === id);
  assert.equal(project.dueOn, "2026-12-03");
  const edited = recordWrite(db, "projects", "update", id, {
    title: "Fictional coastal study II",
    facultyId: 9,
    stage: 4,
    tag: "Finance",
    dueOn: "2027-01-12",
    featured: 1,
  });
  assert.equal(edited.projects.find((p) => p.id === id).owner, "Leela Sample");
  assert.equal(edited.stats.activeProjects, 24);
  assert.equal(
    db
      .prepare(
        "SELECT faculty_id FROM project_members WHERE project_id=? AND role='Lead'",
      )
      .get(id).faculty_id,
    9,
  );
  assert.throws(
    () =>
      recordWrite(db, "projects", "update", id, {
        title: "Valid title",
        facultyId: 8,
        stage: 1,
        tag: "Demo",
        dueOn: "2026-02-31",
        featured: 1,
      }),
    /valid due date/,
  );
  const deleted = recordWrite(db, "projects", "delete", id, {
    confirmed: true,
  });
  assert.equal(
    records(db, 1).projects.some((p) => p.id === id),
    false,
  );
  assert.equal(
    undoOperation(db, 1, deleted.version, deleted.operationId).projects.find(
      (p) => p.id === id,
    ).title,
    "Fictional coastal study II",
  );
  consistent(db);
});
test("project deletion removes owned grants but keeps linked publications and scholars", (t) => {
  const { db } = fixture(t);
  const before = records(db, 1).projects.find((p) => p.id === 1);
  assert.ok(before.links.grants > 0);
  const pubCount = db.prepare("SELECT count(*) n FROM publications").get().n;
  const scholarCount = db
    .prepare("SELECT count(*) n FROM phd_scholars")
    .get().n;
  const deleted = recordWrite(db, "projects", "delete", 1, { confirmed: true });
  assert.equal(
    db.prepare("SELECT count(*) n FROM publications").get().n,
    pubCount,
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM phd_scholars").get().n,
    scholarCount,
  );
  assert.equal(
    db.prepare("SELECT count(*) n FROM grants WHERE project_id=1").get().n,
    0,
  );
  assert.equal(deleted.stats.activeProjects, 23);
  consistent(db);
  undoOperation(db, 1, deleted.version, deleted.operationId);
  assert.equal(
    records(db, 1).projects.find((p) => p.id === 1).links.grants,
    before.links.grants,
  );
  consistent(db);
});
test("record validation, stale editors and insufficient capacity roll back without partial edits", (t) => {
  const { db } = fixture(t);
  assert.throws(
    () =>
      recordWrite(db, "faculty", "create", null, {
        name: "x",
        departmentId: 1,
        research: 80,
      }),
    /Faculty name/,
  );
  assert.throws(
    () =>
      recordWrite(db, "faculty", "create", null, {
        name: "Valid Demo",
        departmentId: 999,
        research: 80,
      }),
    /Department not found/,
  );
  assert.throws(
    () => recordWrite(db, "faculty", "delete", 1, { replacementId: 8 }),
    /Confirm/,
  );
  assert.throws(
    () =>
      recordWrite(db, "courses", "create", null, {
        title: "Bad duplicate",
        departmentId: 1,
        programme: "PGP",
        assignments: [
          { facultyId: 8, hours: 12, section: "A" },
          { facultyId: 9, hours: 12, section: "A" },
        ],
      }),
    /unique name/,
  );
  const before = records(db, 1).courses.length;
  assert.throws(
    () =>
      recordWrite(db, "courses", "create", null, {
        title: "Too much teaching",
        departmentId: 1,
        programme: "PGP",
        assignments: [{ facultyId: 8, hours: 360, section: "1" }],
      }),
    /exceeds available/,
  );
  assert.equal(records(db, 1).courses.length, before);
  assert.equal(version(db), 0);
  assignCourse(db, 1, 0, { facultyId: 8, hours: 12 });
  assert.throws(
    () =>
      manageRecord(db, 1, 1, "faculty", "update", 8, {
        recordsVersion: 0,
        name: "Stale Demo",
        departmentId: 1,
        research: 100,
      }),
    /changed while you were editing/,
  );
  assert.equal(
    dashboard(db, 1).people.find((f) => f.id === 8).name,
    "Dr. Neel Demo",
  );
  consistent(db);
});
test("CRUD HTTP routes persist every entity and require explicit delete confirmation", async (t) => {
  const { db } = fixture(t);
  const server = createAppServer(db);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => new Promise((r) => server.close(r)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (path, data) => {
    const rev = version(db);
    return fetch(base + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        termId: 1,
        expectedVersion: rev,
        recordsVersion: rev,
        ...data,
      }),
    });
  };
  const catalogue = await (await fetch(base + "/api/records?term=1")).json();
  assert.equal(catalogue.projects.length, 25);
  let res = await request("/api/records/faculty", {
    name: "Dr. API Demo",
    departmentId: 1,
    research: 120,
  });
  assert.equal(res.status, 200);
  const f = (await res.json()).recordId;
  res = await request(`/api/records/faculty/${f}/update`, {
    name: "Dr. API Revised",
    departmentId: 2,
    research: 120,
  });
  assert.equal(res.status, 200);
  res = await request("/api/records/courses", {
    title: "API course",
    departmentId: 2,
    programme: "PGP",
    assignments: [{ facultyId: f, hours: 12, section: "A" }],
  });
  const c = (await res.json()).recordId;
  res = await request(`/api/records/courses/${c}/update`, {
    title: "API course revised",
    departmentId: 2,
    programme: "FPM",
    assignments: [],
  });
  assert.equal(res.status, 200);
  res = await request("/api/records/projects", {
    title: "API research demo",
    facultyId: f,
    stage: 0,
    tag: "Demo",
    dueOn: "2026-12-10",
    featured: 1,
  });
  const p = (await res.json()).recordId;
  res = await request(`/api/records/projects/${p}/update`, {
    title: "API research revised",
    facultyId: f,
    stage: 3,
    tag: "Finance",
    dueOn: "2026-12-20",
    featured: 0,
  });
  assert.equal(res.status, 200);
  assert.equal(
    (await request(`/api/records/projects/${p}/delete`, {})).status,
    400,
  );
  assert.equal(
    (await request(`/api/records/projects/${p}/delete`, { confirmed: true }))
      .status,
    200,
  );
  assert.equal(
    (await request(`/api/records/courses/${c}/delete`, { confirmed: true }))
      .status,
    200,
  );
  assert.equal(
    (await request(`/api/records/faculty/${f}/delete`, { confirmed: true }))
      .status,
    200,
  );
  assert.equal(
    (
      await request("/api/records/faculty/999/update", {
        name: "Missing faculty",
        departmentId: 1,
        research: 12,
      })
    ).status,
    404,
  );
  consistent(db);
});

test("an existing version-1 undo snapshot remains restorable after the authorship migration", (t) => {
  const { db } = fixture(t);
  const added = assignCourse(db, 1, 0, { facultyId: 8, hours: 12 });
  const event = db
    .prepare("SELECT before_json FROM activity_log WHERE id=?")
    .get(added.operationId);
  const legacy = JSON.parse(event.before_json);
  for (const p of legacy.publications) delete p.author_name;
  db.prepare("UPDATE activity_log SET before_json=? WHERE id=?").run(
    JSON.stringify(legacy),
    added.operationId,
  );
  const restored = undoOperation(db, 1, added.version, added.operationId);
  assert.equal(restored.people.find((f) => f.id === 8).teaching, 84);
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM publications WHERE author_name='' ")
      .get().n,
    0,
  );
  consistent(db);
});

test("an empty roster stays readable and accepts its first faculty record", (t) => {
  const { db } = fixture(t);
  const keep = new Set([
    "schema_migrations",
    "institutions",
    "departments",
    "academic_terms",
    "rooms",
    "research_stages",
    "rebalance_plans",
    "app_settings",
  ]);
  db.exec("BEGIN;PRAGMA defer_foreign_keys=ON");
  for (const row of db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid DESC",
    )
    .all())
    if (!keep.has(row.name)) db.exec(`DELETE FROM "${row.name}"`);
  db.exec("COMMIT");
  const empty = dashboard(db, 1);
  assert.equal(empty.people.length, 0);
  assert.equal(empty.stats.utilisation, 0);
  assert.equal(empty.plan.canApply, false);
  const added = recordWrite(db, "faculty", "create", null, {
    name: "Dr. First Demo",
    departmentId: 1,
    research: 80,
  });
  assert.equal(added.people.length, 1);
  const deleted = recordWrite(db, "faculty", "delete", added.recordId, {
    confirmed: true,
  });
  assert.equal(deleted.people.length, 0);
  assert.equal(deleted.stats.utilisation, 0);
  consistent(db);
});
