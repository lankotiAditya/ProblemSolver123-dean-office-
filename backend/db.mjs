import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { seed } from "./seed.mjs";
import { seedOffice, officeData } from "./office-data.mjs";
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function check(condition, message, status = 400) {
  if (!condition) throw new ApiError(status, message);
}
export function integer(value, name, min = 1, max = Number.MAX_SAFE_INTEGER) {
  check(
    Number.isInteger(value) && value >= min && value <= max,
    `${name} must be an integer from ${min} to ${max}.`,
  );
  return value;
}
export function openDatabase(
  path = process.env.DATABASE_PATH || resolve("database/research-desk.sqlite"),
) {
  if (path !== ":memory:")
    mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 5000 });
  db.exec("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;");
  const existing = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'",
    )
    .get();
  if (!existing) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(
        readFileSync(
          new URL("./migrations/001_schema.sql", import.meta.url),
          "utf8",
        ),
      );
      seed(db);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();
      throw error;
    }
  }
  if (
    !db.prepare("SELECT version FROM schema_migrations WHERE version=2").get()
  ) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(
        readFileSync(
          new URL(
            "./migrations/002_publication_authorship.sql",
            import.meta.url,
          ),
          "utf8",
        ),
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();
      throw error;
    }
  }
  if (
    !db.prepare("SELECT version FROM schema_migrations WHERE version=3").get()
  ) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(
        readFileSync(
          new URL("./migrations/003_office.sql", import.meta.url),
          "utf8",
        ),
      );
      seedOffice(db);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      db.close();
      throw error;
    }
  }
  return db;
}
export const tableNames = (db) =>
  db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
    )
    .all()
    .map((t) => t.name);
const q = (name) => `"${name.replaceAll('"', '""')}"`;
export function tables(db) {
  return tableNames(db).map((name) => ({
    name,
    count: db.prepare(`SELECT count(*) count FROM ${q(name)}`).get().count,
    columns: db.prepare(`PRAGMA table_info(${q(name)})`).all(),
    foreignKeys: db.prepare(`PRAGMA foreign_key_list(${q(name)})`).all(),
  }));
}
export function tableRows(db, name, page = 1) {
  check(tableNames(db).includes(name), "Table not found.", 404);
  integer(page, "Page", 1, 100000);
  const total = db.prepare(`SELECT count(*) count FROM ${q(name)}`).get().count;
  return {
    name,
    page,
    pageSize: 25,
    total,
    rows: db
      .prepare(
        `SELECT ${name === "office_files" ? "id,mime,size,'Stored attachment — use the request preview' content" : "*"} FROM ${q(name)} ORDER BY rowid LIMIT 25 OFFSET ?`,
      )
      .all((page - 1) * 25),
  };
}
export const version = (db) =>
  db.prepare("SELECT coalesce(max(id),0) version FROM activity_log").get()
    .version;
const latestUndo = (db) =>
  db
    .prepare(
      "SELECT id,message FROM activity_log WHERE kind<>'undo' AND undone_at IS NULL ORDER BY id DESC LIMIT 1",
    )
    .get() ?? null;
const isoDateLabel = (date) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
export function dashboard(db, termId) {
  const selected = Number(
    db.prepare("SELECT value FROM app_settings WHERE key='selected_term'").get()
      .value,
  );
  const term = db
    .prepare("SELECT * FROM academic_terms WHERE id=?")
    .get(termId ?? selected);
  check(term, "Academic term not found.", 404);
  const faculty = db
    .prepare(
      `SELECT f.id,f.name,f.initials,f.department_id departmentId,d.name area,w.teaching_hours teaching,w.research_hours research,w.norm_hours norm FROM faculty f JOIN departments d ON d.id=f.department_id JOIN faculty_workloads w ON w.faculty_id=f.id WHERE w.term_id=? ORDER BY f.id`,
    )
    .all(term.id);
  const people = faculty.map((f) => ({
    ...f,
    projects: db
      .prepare(
        "SELECT count(*) count FROM project_members m JOIN research_projects p ON p.id=m.project_id WHERE m.faculty_id=? AND p.term_id=? AND p.stage_id<>4",
      )
      .get(f.id, term.id).count,
    courses: db
      .prepare(
        "SELECT c.title FROM teaching_assignments a JOIN courses c ON c.id=a.course_id WHERE a.faculty_id=? AND a.term_id=? ORDER BY a.id",
      )
      .all(f.id, term.id)
      .map((c) => c.title),
  }));
  const sessions = db
    .prepare(
      `SELECT s.id,s.weekday day,s.slot,s.movable,r.name room,a.faculty_id facultyId,f.name person,c.title, a.id assignmentId FROM timetable_sessions s JOIN teaching_assignments a ON a.id=s.assignment_id JOIN faculty f ON f.id=a.faculty_id JOIN courses c ON c.id=a.course_id JOIN rooms r ON r.id=s.room_id WHERE a.term_id=? ORDER BY s.id`,
    )
    .all(term.id);
  for (const s of sessions)
    s.clash = sessions.some(
      (other) =>
        other.id !== s.id &&
        other.day === s.day &&
        other.slot === s.slot &&
        (other.room === s.room || other.facultyId === s.facultyId),
    );
  const plan = db
    .prepare("SELECT * FROM rebalance_plans WHERE term_id=?")
    .get(term.id);
  const moves = db
    .prepare(
      `SELECT m.id,m.from_faculty_id 'from',m.to_faculty_id 'to',m.hours,c.title course,f.name source,t.name target FROM rebalance_moves m JOIN teaching_assignments a ON a.id=m.assignment_id JOIN courses c ON c.id=a.course_id JOIN faculty f ON f.id=m.from_faculty_id JOIN faculty t ON t.id=m.to_faculty_id WHERE m.plan_id=? ORDER BY m.id`,
    )
    .all(plan.id)
    .map((m) => ({
      ...m,
      label: `${m.source.replace(/^Dr\.\s*/i, "").split(" ")[0]} → ${m.target.replace(/^Dr\.\s*/i, "").split(" ")[0]}`,
    }));
  const over = people.filter((f) => f.teaching > 132);
  const under = people.filter((f) => f.teaching < 108);
  const projectedBalanced = people.filter((p) => {
    const incoming = moves.find((m) => m.to === p.id),
      outgoing = moves.find((m) => m.from === p.id);
    const hours = p.teaching + (incoming?.hours ?? 0) - (outgoing?.hours ?? 0);
    return hours >= 108 && hours <= 132;
  }).length;
  const changedAssignment =
    db
      .prepare(
        "SELECT m.id FROM rebalance_moves m JOIN teaching_assignments a ON a.id=m.assignment_id WHERE m.plan_id=? AND (a.faculty_id<>m.from_faculty_id OR a.hours<>m.hours)",
      )
      .all(plan.id).length > 0;
  const overloadedRecipient = moves.some((m) => {
    const target = people.find((p) => p.id === m.to);
    return (
      target.teaching + m.hours > 132 ||
      target.research < m.hours ||
      db.prepare("SELECT department_id FROM faculty WHERE id=?").get(m.to)
        .department_id !==
        db
          .prepare(
            "SELECT c.department_id FROM courses c JOIN teaching_assignments a ON a.course_id=c.id JOIN rebalance_moves m ON m.assignment_id=a.id WHERE m.id=?",
          )
          .get(m.id).department_id
    );
  });
  const issue =
    moves.length === 0
      ? "No course moves remain in this plan. Manage course assignments to balance loads."
      : plan.status === "Applied"
        ? "This plan has already been applied."
        : changedAssignment
          ? "A course assignment changed. Undo the latest change or review the plan."
          : overloadedRecipient
            ? "A recipient would be overloaded. Undo the latest assignment before applying the plan."
            : null;
  const alerts = db
    .prepare(
      "SELECT code id,title,detail,faculty_id faculty,severity FROM alerts WHERE term_id=? AND active=1 ORDER BY id",
    )
    .all(term.id)
    .filter((a) => a.id !== "load" || over.length > 0)
    .map((a) =>
      a.id === "load"
        ? {
            ...a,
            title: `${over.length === 3 ? "Three" : over.length} teaching loads over norm`,
            detail: `Up to ${Math.max(...over.map((f) => f.teaching - 120))} h above · ${plan.status === "Applied" ? "Review workload" : "Plan ready"}`,
            faculty: over[0].id,
          }
        : a,
    );
  const reference = term.reference_date;
  const year = reference.slice(0, 4);
  const currentPublications = db
    .prepare(
      "SELECT count(*) n FROM publications WHERE substr(published_on,1,4)=?",
    )
    .get(year).n;
  const previousPublications = db
    .prepare(
      "SELECT count(*) n FROM publications WHERE substr(published_on,1,4)=?",
    )
    .get(String(Number(year) - 1)).n;
  return {
    office: officeData(db, term.id),
    version: version(db),
    institution: db.prepare("SELECT * FROM institutions WHERE id=1").get(),
    profile: JSON.parse(
      db.prepare("SELECT value FROM app_settings WHERE key='profile'").get()
        .value,
    ),
    theme: db.prepare("SELECT value FROM app_settings WHERE key='theme'").get()
      .value,
    term,
    terms: db.prepare("SELECT * FROM academic_terms ORDER BY id").all(),
    people,
    projects: db
      .prepare(
        `SELECT p.id,p.title,p.stage_id stage,p.tag,p.due_on,f.name owner FROM research_projects p JOIN project_members m ON m.project_id=p.id AND m.role='Lead' JOIN faculty f ON f.id=m.faculty_id WHERE p.term_id=? AND p.featured=1 ORDER BY p.id`,
      )
      .all(term.id)
      .map((p) => ({
        ...p,
        owner: p.owner.replace("Dr. ", ""),
        date: isoDateLabel(p.due_on),
      })),
    sessions,
    alerts,
    leaveRequests: db
      .prepare(
        "SELECT l.id,l.faculty_id facultyId,l.release_hours hours FROM leave_requests l JOIN approvals a ON a.leave_request_id=l.id WHERE l.term_id=? AND l.status='Pending' AND a.status='Pending'",
      )
      .all(term.id),
    deadlines: db
      .prepare(
        "SELECT * FROM deadlines WHERE term_id=? AND due_on>=? AND due_on<date(?,'+14 days') ORDER BY due_on",
      )
      .all(term.id, reference, reference),
    plan: {
      ...plan,
      moves,
      projectedBalanced,
      canApply: issue === null,
      issue,
      balanced: people.length - over.length - under.length,
    },
    stats: {
      utilisation: Math.round(
        (100 * people.reduce((s, p) => s + p.teaching, 0)) /
          Math.max(
            1,
            faculty.reduce((s, p) => s + p.norm, 0),
          ),
      ),
      activeProjects: db
        .prepare(
          "SELECT count(*) n FROM research_projects WHERE term_id=? AND stage_id<>4",
        )
        .get(term.id).n,
      publications: currentPublications,
      publicationDelta: currentPublications - previousPublications,
      approvals: db
        .prepare(
          "SELECT count(*) n FROM approvals WHERE term_id=? AND status='Pending'",
        )
        .get(term.id).n,
      approvalsThisWeek: db
        .prepare(
          "SELECT count(*) n FROM approvals WHERE term_id=? AND status='Pending' AND due_on BETWEEN ? AND date(?,'+6 days')",
        )
        .get(term.id, reference, reference).n,
    },
    undo: latestUndo(db),
  };
}
function capture(db) {
  return Object.fromEntries(
    tableNames(db)
      .filter(
        (n) =>
          ![
            "schema_migrations",
            "activity_log",
            "app_settings",
            "office_files",
          ].includes(n),
      )
      .map((n) => [n, db.prepare(`SELECT * FROM ${q(n)}`).all()]),
  );
}
function restore(db, snapshot) {
  db.exec("PRAGMA defer_foreign_keys=ON");
  // Old undo snapshots predate the office register. Preserve those new records.
  for (const name of tableNames(db).filter(
    (n) => n.startsWith("office_") || n.startsWith("seed_"),
  )) {
    if (name !== "office_files" && !snapshot[name])
      snapshot[name] = db.prepare(`SELECT * FROM ${q(name)}`).all();
  }
  const facultyIds = new Set(snapshot.faculty.map((f) => f.id));
  for (const name of ["office_requests", "seed_accounts"])
    for (const row of snapshot[name] ?? []) {
      if (row.faculty_id && !facultyIds.has(row.faculty_id))
        row.faculty_id = null;
    }
  const names = Object.keys(snapshot);
  for (const n of [...names].reverse()) db.exec(`DELETE FROM ${q(n)}`);
  for (const n of names)
    for (const row of snapshot[n]) {
      const cols = Object.keys(row);
      db.prepare(
        `INSERT INTO ${q(n)}(${cols.map(q).join(",")}) VALUES(${cols.map(() => "?").join(",")})`,
      ).run(...cols.map((c) => row[c]));
    }
  db.prepare(
    "UPDATE publications SET author_name=coalesce((SELECT name FROM faculty WHERE id=publications.faculty_id),'Former faculty') WHERE author_name='' ",
  ).run();
}
export function mutate(db, termId, expectedVersion, kind, message, fn) {
  integer(termId, "Term");
  integer(expectedVersion, "Version", 0);
  db.exec("BEGIN IMMEDIATE");
  try {
    check(
      version(db) === expectedVersion,
      "The data changed in another action. Reloaded the latest data; try again.",
      409,
    );
    check(
      db.prepare("SELECT id FROM academic_terms WHERE id=?").get(termId),
      "Academic term not found.",
      404,
    );
    const before = capture(db);
    const extra = fn() ?? {};
    // Reconcile derived attention signals across every term touched by a global catalogue edit.
    for (const term of db.prepare("SELECT id FROM academic_terms").all()) {
      const overloaded = db
        .prepare(
          "SELECT faculty_id FROM faculty_workloads WHERE term_id=? AND teaching_hours>healthy_max ORDER BY teaching_hours DESC LIMIT 1",
        )
        .get(term.id);
      if (overloaded)
        db.prepare(
          "INSERT INTO alerts(term_id,code,title,detail,faculty_id,severity,active) VALUES(?,'load','Teaching loads over norm','Review workload',?,'high',1) ON CONFLICT(term_id,code) DO UPDATE SET active=1,faculty_id=excluded.faculty_id",
        ).run(term.id, overloaded.faculty_id);
      else
        db.prepare(
          "UPDATE alerts SET active=0 WHERE term_id=? AND code='load'",
        ).run(term.id);
      const conflict = db
        .prepare(
          "SELECT a.faculty_id FROM timetable_sessions s JOIN teaching_assignments a ON a.id=s.assignment_id WHERE a.term_id=? AND EXISTS(SELECT 1 FROM timetable_sessions other JOIN teaching_assignments oa ON oa.id=other.assignment_id WHERE other.id<>s.id AND oa.term_id=a.term_id AND other.weekday=s.weekday AND other.slot=s.slot AND (other.room_id=s.room_id OR oa.faculty_id=a.faculty_id)) LIMIT 1",
        )
        .get(term.id);
      if (conflict)
        db.prepare(
          "INSERT INTO alerts(term_id,code,title,detail,faculty_id,severity,active) VALUES(?,'clash','Two sessions, one room','Review the teaching timetable',?,'high',1) ON CONFLICT(term_id,code) DO UPDATE SET active=1,faculty_id=excluded.faculty_id",
        ).run(term.id, conflict.faculty_id);
      else
        db.prepare(
          "UPDATE alerts SET active=0 WHERE term_id=? AND code='clash'",
        ).run(term.id);
    }
    const operationId = Number(
      db
        .prepare(
          "INSERT INTO activity_log(term_id,kind,message,before_json) VALUES(?,?,?,?)",
        )
        .run(termId, kind, message, JSON.stringify(before)).lastInsertRowid,
    );
    if (kind === "apply-plan")
      db.prepare(
        "UPDATE rebalance_plans SET applied_operation_id=? WHERE term_id=?",
      ).run(operationId, termId);
    db.exec("COMMIT");
    return { ...dashboard(db, termId), operationId, ...extra };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
export function undoOperation(db, termId, expectedVersion, id) {
  integer(id, "Operation");
  return mutate(db, termId, expectedVersion, "undo", "Change undone", () => {
    const log = db.prepare("SELECT * FROM activity_log WHERE id=?").get(id);
    check(
      log && log.before_json && !log.undone_at && log.kind !== "undo",
      "This change cannot be undone.",
      409,
    );
    check(
      latestUndo(db)?.id === id,
      "A newer change exists. Undo the latest change first in View database.",
      409,
    );
    check(
      log.term_id === termId,
      "Switch to the term where this change was made before undoing it.",
      409,
    );
    restore(db, JSON.parse(log.before_json));
    db.prepare(
      "UPDATE activity_log SET undone_at=CURRENT_TIMESTAMP WHERE id=?",
    ).run(id);
  });
}
export function applyPlan(db, termId, expectedVersion) {
  return mutate(
    db,
    termId,
    expectedVersion,
    "apply-plan",
    "Plan applied",
    () => {
      const plan = db
        .prepare("SELECT * FROM rebalance_plans WHERE term_id=?")
        .get(termId);
      check(
        plan && plan.status === "Proposed",
        "This plan has already been applied.",
        409,
      );
      const moves = db
        .prepare("SELECT * FROM rebalance_moves WHERE plan_id=?")
        .all(plan.id);
      check(moves.length > 0, "No course moves are available.", 409);
      for (const m of moves) {
        const a = db
          .prepare(
            "SELECT * FROM teaching_assignments WHERE id=? AND term_id=?",
          )
          .get(m.assignment_id, termId);
        check(
          a && a.faculty_id === m.from_faculty_id && a.hours === m.hours,
          "The course assignment changed. Review the plan before applying it.",
          409,
        );
        const target = db
          .prepare(
            "SELECT w.*,f.department_id FROM faculty_workloads w JOIN faculty f ON f.id=w.faculty_id WHERE w.faculty_id=? AND w.term_id=?",
          )
          .get(m.to_faculty_id, termId);
        const course = db
          .prepare("SELECT * FROM courses WHERE id=?")
          .get(a.course_id);
        check(
          target && target.department_id === course.department_id,
          "The proposed recipient is not compatible with this course.",
          409,
        );
        check(
          target.teaching_hours + m.hours <= target.healthy_max,
          "The proposed recipient would be overloaded. Review assignments before applying the plan.",
          409,
        );
        check(
          target.research_hours >= m.hours,
          "The recipient does not have enough research capacity for this move.",
          409,
        );
        db.prepare(
          "UPDATE faculty_workloads SET teaching_hours=teaching_hours-?,research_hours=research_hours+? WHERE faculty_id=? AND term_id=?",
        ).run(m.hours, m.hours, m.from_faculty_id, termId);
        db.prepare(
          "UPDATE faculty_workloads SET teaching_hours=teaching_hours+?,research_hours=research_hours-? WHERE faculty_id=? AND term_id=?",
        ).run(m.hours, m.hours, m.to_faculty_id, termId);
        db.prepare(
          "UPDATE teaching_assignments SET faculty_id=? WHERE id=?",
        ).run(m.to_faculty_id, a.id);
      }
      db.prepare("UPDATE rebalance_plans SET status='Applied' WHERE id=?").run(
        plan.id,
      );
      db.prepare(
        "UPDATE alerts SET active=0 WHERE term_id=? AND code='load'",
      ).run(termId);
    },
  );
}
export function assignCourse(db, termId, expectedVersion, body) {
  integer(body.facultyId, "Faculty");
  integer(body.hours, "Hours", 1, 60);
  return mutate(
    db,
    termId,
    expectedVersion,
    "assign-course",
    "Course assigned",
    () => {
      const f = db
        .prepare(
          "SELECT f.department_id,w.research_hours FROM faculty f JOIN faculty_workloads w ON w.faculty_id=f.id WHERE f.id=? AND w.term_id=?",
        )
        .get(body.facultyId, termId);
      check(f, "Faculty member not found in this term.", 404);
      check(
        f.research_hours >= body.hours,
        "This assignment would exceed available research hours. Reduce the hours.",
        409,
      );
      const courseId = Number(
        db
          .prepare("INSERT INTO courses(department_id,title) VALUES(?,?)")
          .run(f.department_id, "Supplementary teaching (demo)")
          .lastInsertRowid,
      );
      db.prepare(
        "INSERT INTO teaching_assignments(course_id,faculty_id,term_id,hours) VALUES(?,?,?,?)",
      ).run(courseId, body.facultyId, termId, body.hours);
      db.prepare(
        "UPDATE faculty_workloads SET teaching_hours=teaching_hours+?,research_hours=research_hours-? WHERE faculty_id=? AND term_id=?",
      ).run(body.hours, body.hours, body.facultyId, termId);
    },
  );
}
export function approveLeave(db, termId, expectedVersion, body) {
  integer(body.facultyId, "Faculty");
  return mutate(
    db,
    termId,
    expectedVersion,
    "approve-leave",
    "Research leave approved",
    () => {
      const leave = db
        .prepare(
          "SELECT l.*,a.id approval_id FROM leave_requests l JOIN approvals a ON a.leave_request_id=l.id WHERE l.term_id=? AND l.faculty_id=? AND l.status='Pending' AND a.status='Pending' ORDER BY l.id LIMIT 1",
        )
        .get(termId, body.facultyId);
      check(
        leave,
        "There is no pending research leave for this faculty member. Choose a pending request.",
        409,
      );
      const w = db
        .prepare(
          "SELECT teaching_hours FROM faculty_workloads WHERE faculty_id=? AND term_id=?",
        )
        .get(body.facultyId, termId);
      check(
        w.teaching_hours >= leave.release_hours,
        "The requested release exceeds the current teaching load.",
        409,
      );
      // Split release across existing assignments so their sum always matches the workload.
      let remaining = leave.release_hours;
      for (const a of db
        .prepare(
          "SELECT * FROM teaching_assignments WHERE faculty_id=? AND term_id=? ORDER BY hours DESC,id",
        )
        .all(body.facultyId, termId)) {
        if (remaining <= 0) break;
        const release = Math.min(remaining, a.hours);
        if (a.hours === release) {
          check(
            !db
              .prepare(
                "SELECT id FROM timetable_sessions WHERE assignment_id=?",
              )
              .get(a.id) &&
              !db
                .prepare("SELECT id FROM rebalance_moves WHERE assignment_id=?")
                .get(a.id),
            "This leave would remove a scheduled course. Reassign the course first.",
            409,
          );
          db.prepare("DELETE FROM teaching_assignments WHERE id=?").run(a.id);
        } else
          db.prepare(
            "UPDATE teaching_assignments SET hours=hours-? WHERE id=?",
          ).run(release, a.id);
        remaining -= release;
      }
      check(
        remaining === 0,
        "There are insufficient course hours to release.",
        409,
      );
      db.prepare(
        "UPDATE faculty_workloads SET teaching_hours=teaching_hours-?,research_hours=research_hours+? WHERE faculty_id=? AND term_id=?",
      ).run(leave.release_hours, leave.release_hours, body.facultyId, termId);
      db.prepare("UPDATE leave_requests SET status='Approved' WHERE id=?").run(
        leave.id,
      );
      db.prepare(
        "UPDATE approvals SET status='Approved',decided_at=CURRENT_TIMESTAMP WHERE id=?",
      ).run(leave.approval_id);
      db.prepare(
        "UPDATE alerts SET active=0 WHERE term_id=? AND code='leave'",
      ).run(termId);
    },
  );
}
export function addProject(db, termId, expectedVersion, body) {
  integer(body.facultyId, "Faculty");
  check(
    typeof body.title === "string" &&
      body.title.trim().length >= 3 &&
      body.title.trim().length <= 160,
    "Project title must contain 3 to 160 characters.",
  );
  return mutate(
    db,
    termId,
    expectedVersion,
    "add-project",
    "Project added",
    () => {
      check(
        db
          .prepare(
            "SELECT faculty_id FROM faculty_workloads WHERE faculty_id=? AND term_id=?",
          )
          .get(body.facultyId, termId),
        "Project owner not found in this term.",
        404,
      );
      const date = db
        .prepare(
          "SELECT date(reference_date,'+14 days') due FROM academic_terms WHERE id=?",
        )
        .get(termId).due;
      const id = Number(
        db
          .prepare(
            "INSERT INTO research_projects(term_id,title,stage_id,tag,due_on,featured) VALUES(?,?,0,'New proposal',?,1)",
          )
          .run(termId, body.title.trim(), date).lastInsertRowid,
      );
      db.prepare("INSERT INTO project_members VALUES(?,?,'Lead')").run(
        id,
        body.facultyId,
      );
      return { projectId: id };
    },
  );
}
export function moveProject(db, termId, expectedVersion, id, stage) {
  integer(id, "Project");
  integer(stage, "Stage", 0, 4);
  return mutate(
    db,
    termId,
    expectedVersion,
    "move-project",
    "Project stage updated",
    () => {
      const project = db
        .prepare(
          "SELECT id,stage_id FROM research_projects WHERE id=? AND term_id=?",
        )
        .get(id, termId);
      check(project, "Project not found in this term.", 404);
      check(
        project.stage_id !== stage,
        "This project is already in that stage.",
        409,
      );
      db.prepare("UPDATE research_projects SET stage_id=? WHERE id=?").run(
        stage,
        id,
      );
    },
  );
}
export function resolveClash(db, termId, expectedVersion) {
  return mutate(
    db,
    termId,
    expectedVersion,
    "resolve-clash",
    "Clash resolved",
    () => {
      const sessions = dashboard(db, termId).sessions;
      const target =
        sessions.find((s) => s.movable && s.clash) ??
        sessions.find((s) => s.clash);
      check(target, "There is no timetable clash to resolve.", 409);
      const candidate = [
        { day: 2, slot: 1, room: "B-204" },
        ...Array.from({ length: 15 }, (_, i) => ({
          day: Math.floor(i / 3),
          slot: i % 3,
          room: "B-204",
        })),
      ].find(
        (c) =>
          !sessions.some(
            (s) =>
              s.id !== target.id &&
              s.day === c.day &&
              s.slot === c.slot &&
              (s.room === c.room || s.facultyId === target.facultyId),
          ),
      );
      check(
        candidate,
        "No compatible free slot exists. Review the timetable.",
        409,
      );
      db.prepare(
        "UPDATE timetable_sessions SET weekday=?,slot=?,room_id=(SELECT id FROM rooms WHERE name=?) WHERE id=?",
      ).run(candidate.day, candidate.slot, candidate.room, target.id);
      db.prepare(
        "UPDATE alerts SET active=0 WHERE term_id=? AND code='clash'",
      ).run(termId);
    },
  );
}
export function demoAction(db, termId, expectedVersion, action) {
  check(["new-alert", "show-clash"].includes(action), "Unknown demo action.");
  return mutate(
    db,
    termId,
    expectedVersion,
    action,
    action === "new-alert" ? "New alert added" : "Timetable clash shown",
    () => {
      if (action === "new-alert") {
        const person = db
          .prepare(
            "SELECT f.id,f.name FROM faculty f JOIN faculty_workloads w ON w.faculty_id=f.id WHERE w.term_id=? ORDER BY (f.id=7) DESC,f.id LIMIT 1",
          )
          .get(termId);
        check(person, "Add a faculty member before triggering an alert.", 409);
        db.prepare(
          "INSERT INTO alerts(term_id,code,title,detail,faculty_id,severity) VALUES(?,'new','A project update is overdue',?,?,'medium') ON CONFLICT(term_id,code) DO UPDATE SET active=1,faculty_id=excluded.faculty_id,detail=excluded.detail",
        ).run(termId, person.name + " · 2 days overdue", person.id);
      } else {
        check(
          db
            .prepare(
              "SELECT s.id FROM timetable_sessions s JOIN teaching_assignments a ON a.id=s.assignment_id WHERE a.term_id=? AND s.movable=1",
            )
            .get(termId),
          "No movable session remains in this term.",
          409,
        );
        db.prepare(
          "UPDATE timetable_sessions SET weekday=0,slot=0,room_id=1 WHERE movable=1 AND assignment_id IN(SELECT id FROM teaching_assignments WHERE term_id=?)",
        ).run(termId);
        db.prepare(
          "UPDATE alerts SET active=1 WHERE term_id=? AND code='clash'",
        ).run(termId);
      }
    },
  );
}
