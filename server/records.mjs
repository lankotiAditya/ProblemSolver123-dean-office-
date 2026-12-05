import { check, integer, mutate, version } from "./db.mjs";
const count = (db, sql, ...args) => db.prepare(sql).get(...args).n;
function text(value, label, max = 160, min = 1) {
  check(
    typeof value === "string" &&
      value.trim().length >= min &&
      value.trim().length <= max,
    `${label} must contain ${min} to ${max} characters.`,
  );
  return value.trim();
}
function date(value) {
  check(
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value),
    "Choose a valid due date.",
  );
  const parsed = new Date(value + "T12:00:00Z");
  check(
    Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value,
    "Choose a valid due date.",
  );
  return value;
}
function has(db, table, id, label) {
  integer(id, label);
  const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id);
  check(row, `${label} not found.`, 404);
  return row;
}
function facultyLinks(db, id) {
  return {
    assignments: count(
      db,
      "SELECT count(*) n FROM teaching_assignments WHERE faculty_id=?",
      id,
    ),
    sessions: count(
      db,
      "SELECT count(*) n FROM timetable_sessions WHERE assignment_id IN(SELECT id FROM teaching_assignments WHERE faculty_id=?)",
      id,
    ),
    projects: count(
      db,
      "SELECT count(*) n FROM project_members WHERE faculty_id=? AND role='Lead'",
      id,
    ),
    memberships: count(
      db,
      "SELECT count(*) n FROM project_members WHERE faculty_id=?",
      id,
    ),
    publications: count(
      db,
      "SELECT count(*) n FROM publications WHERE faculty_id=?",
      id,
    ),
    scholars: count(
      db,
      "SELECT count(*) n FROM phd_scholars WHERE supervisor_id=?",
      id,
    ),
    leaveRequests: count(
      db,
      "SELECT count(*) n FROM leave_requests WHERE faculty_id=?",
      id,
    ),
    planMoves: count(
      db,
      "SELECT count(*) n FROM rebalance_moves WHERE from_faculty_id=? OR to_faculty_id=?",
      id,
      id,
    ),
  };
}
function courseLinks(db, id) {
  return {
    assignments: count(
      db,
      "SELECT count(*) n FROM teaching_assignments WHERE course_id=?",
      id,
    ),
    sessions: count(
      db,
      "SELECT count(*) n FROM timetable_sessions WHERE assignment_id IN(SELECT id FROM teaching_assignments WHERE course_id=?)",
      id,
    ),
    planMoves: count(
      db,
      "SELECT count(*) n FROM rebalance_moves WHERE assignment_id IN(SELECT id FROM teaching_assignments WHERE course_id=?)",
      id,
    ),
  };
}
function projectLinks(db, id) {
  return {
    members: count(
      db,
      "SELECT count(*) n FROM project_members WHERE project_id=?",
      id,
    ),
    publications: count(
      db,
      "SELECT count(*) n FROM publications WHERE project_id=?",
      id,
    ),
    grants: count(db, "SELECT count(*) n FROM grants WHERE project_id=?", id),
    approvals: count(
      db,
      "SELECT count(*) n FROM approvals WHERE project_id=?",
      id,
    ),
    deadlines: count(
      db,
      "SELECT count(*) n FROM deadlines WHERE project_id=?",
      id,
    ),
    scholars: count(
      db,
      "SELECT count(*) n FROM phd_scholars WHERE project_id=?",
      id,
    ),
  };
}
export function records(db, termId) {
  integer(termId, "Term");
  has(db, "academic_terms", termId, "Term");
  return {
    version: version(db),
    departments: db
      .prepare("SELECT id,name FROM departments ORDER BY name")
      .all(),
    faculty: db
      .prepare(
        "SELECT f.id,f.name,f.initials,f.department_id departmentId,d.name department,w.research_hours research,w.teaching_hours teaching FROM faculty f JOIN departments d ON d.id=f.department_id JOIN faculty_workloads w ON w.faculty_id=f.id WHERE w.term_id=? ORDER BY f.name",
      )
      .all(termId)
      .map((f) => ({ ...f, links: facultyLinks(db, f.id) })),
    courses: db
      .prepare(
        "SELECT c.id,c.title,c.department_id departmentId,c.programme,d.name department FROM courses c JOIN departments d ON d.id=c.department_id ORDER BY c.title,c.id",
      )
      .all()
      .map((c) => ({
        ...c,
        assignments: db
          .prepare(
            "SELECT id,faculty_id facultyId,hours,section FROM teaching_assignments WHERE course_id=? AND term_id=? ORDER BY id",
          )
          .all(c.id, termId),
        links: courseLinks(db, c.id),
      })),
    projects: db
      .prepare(
        "SELECT p.id,p.title,p.stage_id stage,p.tag,p.due_on dueOn,p.featured,m.faculty_id facultyId,f.name owner FROM research_projects p JOIN project_members m ON m.project_id=p.id AND m.role='Lead' JOIN faculty f ON f.id=m.faculty_id WHERE p.term_id=? ORDER BY p.title,p.id",
      )
      .all(termId)
      .map((p) => ({ ...p, links: projectLinks(db, p.id) })),
  };
}
function reviseLoads(db, termId, before) {
  const all = db
    .prepare(
      "SELECT faculty_id,teaching_hours,research_hours FROM faculty_workloads WHERE term_id=?",
    )
    .all(termId);
  for (const f of all) {
    const teaching = db
      .prepare(
        "SELECT coalesce(sum(hours),0) n FROM teaching_assignments WHERE faculty_id=? AND term_id=?",
      )
      .get(f.faculty_id, termId).n;
    const delta = teaching - (before.get(f.faculty_id) ?? f.teaching_hours);
    const research = f.research_hours - delta;
    check(
      research >= 0,
      "This assignment exceeds available research hours. Reduce teaching hours or edit the faculty research hours first.",
      409,
    );
    db.prepare(
      "UPDATE faculty_workloads SET teaching_hours=?,research_hours=? WHERE faculty_id=? AND term_id=?",
    ).run(teaching, research, f.faculty_id, termId);
  }
}
const loads = (db, term) =>
  new Map(
    db
      .prepare(
        "SELECT faculty_id,teaching_hours FROM faculty_workloads WHERE term_id=?",
      )
      .all(term)
      .map((w) => [w.faculty_id, w.teaching_hours]),
  );
function removeAssignments(db, ids) {
  for (const id of ids) {
    db.prepare("DELETE FROM rebalance_moves WHERE assignment_id=?").run(id);
    db.prepare("DELETE FROM timetable_sessions WHERE assignment_id=?").run(id);
    db.prepare("DELETE FROM teaching_assignments WHERE id=?").run(id);
  }
}
function saveFaculty(db, termId, id, data) {
  const name = text(data.name, "Faculty name", 100, 2);
  const department = has(db, "departments", data.departmentId, "Department");
  integer(data.research, "Research hours", 0, 600);
  const initials = name
    .replace(/^(Dr\.?|Prof\.?)\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => [...n][0])
    .join("")
    .toLocaleUpperCase();
  if (id) {
    has(db, "faculty", id, "Faculty");
    db.prepare(
      "UPDATE faculty SET name=?,department_id=?,initials=? WHERE id=?",
    ).run(name, department.id, initials, id);
    db.prepare(
      "UPDATE faculty_workloads SET research_hours=? WHERE faculty_id=? AND term_id=?",
    ).run(data.research, id, termId);
    db.prepare("UPDATE publications SET author_name=? WHERE faculty_id=?").run(
      name,
      id,
    );
  } else {
    id = Number(
      db
        .prepare(
          "INSERT INTO faculty(department_id,name,initials) VALUES(?,?,?)",
        )
        .run(department.id, name, initials).lastInsertRowid,
    );
    for (const term of db.prepare("SELECT id FROM academic_terms").all())
      db.prepare(
        "INSERT INTO faculty_workloads(faculty_id,term_id,teaching_hours,research_hours) VALUES(?,?,0,?)",
      ).run(id, term.id, data.research);
  }
  return id;
}
function saveCourse(db, termId, id, data) {
  const title = text(data.title, "Course title");
  has(db, "departments", data.departmentId, "Department");
  const programme = text(data.programme, "Programme", 40);
  check(
    Array.isArray(data.assignments) && data.assignments.length <= 20,
    "A course can have up to 20 teaching sections.",
  );
  const sections = new Set(),
    assignmentIds = new Set();
  for (const a of data.assignments) {
    integer(a.facultyId, "Faculty");
    integer(a.hours, "Teaching hours", 1, 360);
    a.section = text(a.section, "Section", 12);
    check(
      /^[\p{L}\p{N} -]+$/u.test(a.section),
      "Section can contain letters, numbers, spaces and hyphens.",
    );
    check(!sections.has(a.section), "Each section must have a unique name.");
    sections.add(a.section);
    check(
      db
        .prepare(
          "SELECT faculty_id FROM faculty_workloads WHERE faculty_id=? AND term_id=?",
        )
        .get(a.facultyId, termId),
      "Choose a faculty member in this term.",
      404,
    );
    if (a.id !== undefined) {
      integer(a.id, "Assignment");
      check(!assignmentIds.has(a.id), "An assignment cannot be listed twice.");
      assignmentIds.add(a.id);
    }
  }
  if (id) has(db, "courses", id, "Course");
  else
    id = Number(
      db
        .prepare(
          "INSERT INTO courses(department_id,title,programme) VALUES(?,?,?)",
        )
        .run(data.departmentId, title, programme).lastInsertRowid,
    );
  const before = loads(db, termId);
  const old = db
    .prepare(
      "SELECT * FROM teaching_assignments WHERE course_id=? AND term_id=?",
    )
    .all(id, termId);
  for (const a of data.assignments)
    if (a.id !== undefined)
      check(
        old.some((row) => row.id === a.id),
        "This assignment does not belong to this course and term.",
        409,
      );
  db.prepare(
    "UPDATE courses SET title=?,department_id=?,programme=? WHERE id=?",
  ).run(title, data.departmentId, programme, id);
  // Vacate section labels before swaps; preserve IDs so timetable sessions keep their links.
  for (const a of old)
    db.prepare("UPDATE teaching_assignments SET section=? WHERE id=?").run(
      `__edit_${a.id}`,
      a.id,
    );
  removeAssignments(
    db,
    old.filter((a) => !assignmentIds.has(a.id)).map((a) => a.id),
  );
  for (const a of data.assignments) {
    if (a.id !== undefined)
      db.prepare(
        "UPDATE teaching_assignments SET faculty_id=?,hours=?,section=? WHERE id=?",
      ).run(a.facultyId, a.hours, a.section, a.id);
    else
      db.prepare(
        "INSERT INTO teaching_assignments(course_id,faculty_id,term_id,hours,section) VALUES(?,?,?,?,?)",
      ).run(id, a.facultyId, termId, a.hours, a.section);
  }
  reviseLoads(db, termId, before);
  return id;
}
function saveProject(db, termId, id, data) {
  const title = text(data.title, "Project title", 160, 3),
    tag = text(data.tag, "Research area", 60),
    dueOn = date(data.dueOn);
  integer(data.stage, "Stage", 0, 4);
  integer(data.featured, "Show in pipeline", 0, 1);
  check(
    db
      .prepare(
        "SELECT faculty_id FROM faculty_workloads WHERE faculty_id=? AND term_id=?",
      )
      .get(data.facultyId, termId),
    "Choose a project owner in this term.",
    404,
  );
  if (id) {
    const project = has(db, "research_projects", id, "Project");
    check(project.term_id === termId, "Project not found in this term.", 404);
    db.prepare(
      "UPDATE research_projects SET title=?,stage_id=?,tag=?,due_on=?,featured=? WHERE id=?",
    ).run(title, data.stage, tag, dueOn, data.featured, id);
    db.prepare(
      "DELETE FROM project_members WHERE project_id=? AND role='Lead'",
    ).run(id);
    db.prepare(
      "INSERT INTO project_members(project_id,faculty_id,role) VALUES(?,?,'Lead') ON CONFLICT(project_id,faculty_id) DO UPDATE SET role='Lead'",
    ).run(id, data.facultyId);
  } else {
    id = Number(
      db
        .prepare(
          "INSERT INTO research_projects(term_id,title,stage_id,tag,due_on,featured) VALUES(?,?,?,?,?,?)",
        )
        .run(termId, title, data.stage, tag, dueOn, data.featured)
        .lastInsertRowid,
    );
    db.prepare("INSERT INTO project_members VALUES(?,?,'Lead')").run(
      id,
      data.facultyId,
    );
  }
  return id;
}
function deleteFaculty(db, id, data) {
  const faculty = has(db, "faculty", id, "Faculty"),
    links = facultyLinks(db, id);
  if (links.projects || links.scholars) {
    const replacement = has(
      db,
      "faculty",
      data.replacementId,
      "Replacement faculty",
    );
    check(
      replacement.id !== id,
      "Choose a different replacement faculty member.",
    );
    for (const project of db
      .prepare(
        "SELECT project_id FROM project_members WHERE faculty_id=? AND role='Lead'",
      )
      .all(id)) {
      db.prepare(
        "DELETE FROM project_members WHERE project_id=? AND faculty_id=?",
      ).run(project.project_id, id);
      db.prepare(
        "INSERT INTO project_members VALUES(?,?,'Lead') ON CONFLICT(project_id,faculty_id) DO UPDATE SET role='Lead'",
      ).run(project.project_id, replacement.id);
    }
    db.prepare(
      "UPDATE phd_scholars SET supervisor_id=? WHERE supervisor_id=?",
    ).run(replacement.id, id);
  }
  db.prepare(
    "UPDATE publications SET author_name=?,faculty_id=NULL WHERE faculty_id=?",
  ).run(faculty.name, id);
  const assignments = db
    .prepare("SELECT id FROM teaching_assignments WHERE faculty_id=?")
    .all(id);
  removeAssignments(
    db,
    assignments.map((a) => a.id),
  );
  db.prepare(
    "DELETE FROM rebalance_moves WHERE from_faculty_id=? OR to_faculty_id=?",
  ).run(id, id);
  db.prepare("DELETE FROM project_members WHERE faculty_id=?").run(id);
  db.prepare(
    "DELETE FROM approvals WHERE leave_request_id IN(SELECT id FROM leave_requests WHERE faculty_id=?)",
  ).run(id);
  db.prepare("DELETE FROM leave_requests WHERE faculty_id=?").run(id);
  db.prepare("DELETE FROM alerts WHERE faculty_id=?").run(id);
  db.prepare("DELETE FROM faculty_workloads WHERE faculty_id=?").run(id);
  db.prepare("DELETE FROM faculty WHERE id=?").run(id);
}
function deleteCourse(db, id) {
  has(db, "courses", id, "Course");
  const affected = db
    .prepare(
      "SELECT DISTINCT term_id FROM teaching_assignments WHERE course_id=?",
    )
    .all(id)
    .map((r) => ({ term: r.term_id, before: loads(db, r.term_id) }));
  removeAssignments(
    db,
    db
      .prepare("SELECT id FROM teaching_assignments WHERE course_id=?")
      .all(id)
      .map((a) => a.id),
  );
  db.prepare("DELETE FROM courses WHERE id=?").run(id);
  for (const item of affected) reviseLoads(db, item.term, item.before);
}
function deleteProject(db, termId, id) {
  const p = has(db, "research_projects", id, "Project");
  check(p.term_id === termId, "Project not found in this term.", 404);
  db.prepare("UPDATE publications SET project_id=NULL WHERE project_id=?").run(
    id,
  );
  db.prepare("UPDATE phd_scholars SET project_id=NULL WHERE project_id=?").run(
    id,
  );
  for (const table of ["grants", "approvals", "deadlines"])
    db.prepare(`DELETE FROM ${table} WHERE project_id=?`).run(id);
  db.prepare("DELETE FROM project_members WHERE project_id=?").run(id);
  db.prepare("DELETE FROM research_projects WHERE id=?").run(id);
}
export function manageRecord(
  db,
  termId,
  expectedVersion,
  entity,
  action,
  id,
  data,
) {
  check(
    ["faculty", "courses", "projects"].includes(entity),
    "Unknown record type.",
    404,
  );
  check(
    ["create", "update", "delete"].includes(action),
    "Unknown record action.",
    404,
  );
  if (action !== "create") integer(id, "Record");
  if (action === "delete")
    check(data.confirmed === true, "Confirm the deletion before continuing.");
  integer(data.recordsVersion, "Records version", 0);
  check(
    data.recordsVersion === expectedVersion,
    "These records changed while you were editing. Reload the record, review it and try again.",
    409,
  );
  const label = { faculty: "Faculty", courses: "Course", projects: "Project" }[
    entity
  ];
  const verb = { create: "added", update: "updated", delete: "deleted" }[
    action
  ];
  return mutate(
    db,
    termId,
    expectedVersion,
    `${action}-${entity}`,
    `${label} ${verb}`,
    () => {
      if (action === "delete") {
        if (entity === "faculty") deleteFaculty(db, id, data);
        else if (entity === "courses") deleteCourse(db, id);
        else deleteProject(db, termId, id);
        return { recordId: id };
      }
      const recordId =
        entity === "faculty"
          ? saveFaculty(db, termId, id, data)
          : entity === "courses"
            ? saveCourse(db, termId, id, data)
            : saveProject(db, termId, id, data);
      return { recordId };
    },
  );
}
