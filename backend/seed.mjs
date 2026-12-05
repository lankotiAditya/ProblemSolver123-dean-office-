import { faculty, moves, projects } from "./fixtures/demo-data.mjs";
export function seed(db) {
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  run(
    "INSERT INTO institutions VALUES(1,?,?,?,1)",
    "Indian Institute of Management Lucknow",
    "Office of the Dean (Research)",
    "/assets/iiml-logo.webp",
  );
  const areas = [...new Set(faculty.map((f) => f.area))];
  areas.forEach((name, i) =>
    run("INSERT INTO departments VALUES(?,1,?)", i + 1, name),
  );
  faculty.forEach((f) =>
    run(
      "INSERT INTO faculty VALUES(?,?,?,?)",
      f.id,
      areas.indexOf(f.area) + 1,
      f.name,
      f.initials,
    ),
  );
  ["Proposal", "Funded", "In progress", "Under review", "Published"].forEach(
    (s, i) => run("INSERT INTO research_stages VALUES(?,?)", i, s),
  );
  run("INSERT INTO rooms VALUES(1,'B-201'),(2,'B-204')");
  const courseIds = new Map();
  let courseId = 0;
  for (const f of faculty)
    for (const title of f.courses) {
      courseIds.set(title, ++courseId);
      run(
        "INSERT INTO courses(id,department_id,title) VALUES(?,?,?)",
        courseId,
        areas.indexOf(f.area) + 1,
        title,
      );
    }
  for (const term of [
    {
      id: 1,
      label: "Term II · 2026–27",
      start: "2026-11-01",
      end: "2027-01-31",
    },
    {
      id: 2,
      label: "Term III · 2026–27",
      start: "2027-02-01",
      end: "2027-04-30",
    },
  ]) {
    const base = term.id === 1 ? "2026-11" : "2027-02";
    run(
      "INSERT INTO academic_terms VALUES(?,?,?,?,?)",
      term.id,
      term.label,
      term.start,
      term.end,
      `${base}-14`,
    );
    for (const [i, f] of faculty.entries()) {
      run(
        "INSERT INTO faculty_workloads(faculty_id,term_id,teaching_hours,research_hours) VALUES(?,?,?,?)",
        f.id,
        term.id,
        f.teaching,
        f.research + (term.id === 2 ? (i % 2 ? 6 : 12) : 0),
      );
      const move = moves.find((m) => m.from === f.id);
      for (const [j, title] of f.courses.entries())
        run(
          "INSERT INTO teaching_assignments(course_id,faculty_id,term_id,hours,section) VALUES(?,?,?,?,?)",
          courseIds.get(title),
          f.id,
          term.id,
          move
            ? title === move.course
              ? move.hours
              : f.teaching - move.hours
            : f.teaching / f.courses.length,
          String(j + 1),
        );
    }
    const assignments = db
      .prepare(
        "SELECT a.id,c.title FROM teaching_assignments a JOIN courses c ON c.id=a.course_id WHERE a.term_id=?",
      )
      .all(term.id);
    const aid = (title) => assignments.find((a) => a.title === title).id;
    for (const [title, day, slot, room, movable] of [
      ["Decision modelling", 0, 0, 1, 0],
      ["Corporate finance", 1, 1, 1, 0],
      ["Consumer behaviour", 2, 0, 1, 0],
      ["Operations strategy", 3, 2, 1, 0],
      ["Competitive strategy", 4, 1, 1, 0],
      ["Business statistics", 0, 0, 1, 1],
    ])
      run(
        "INSERT INTO timetable_sessions(assignment_id,room_id,weekday,slot,movable) VALUES(?,?,?,?,?)",
        aid(title),
        room,
        day,
        slot,
        movable,
      );
    const projectIds = [];
    const activeCounts = new Map(faculty.map((f) => [f.id, 0]));
    const addProject = (title, owner, stage, tag, day, featured) => {
      const result = run(
        "INSERT INTO research_projects(term_id,title,stage_id,tag,due_on,featured) VALUES(?,?,?,?,?,?)",
        term.id,
        title,
        stage,
        tag,
        `${base}-${day}`,
        featured,
      );
      const id = Number(result.lastInsertRowid);
      run("INSERT INTO project_members VALUES(?,?,'Lead')", id, owner);
      projectIds.push(id);
      if (stage !== 4) activeCounts.set(owner, activeCounts.get(owner) + 1);
      return id;
    };
    for (const p of projects) {
      const owner = faculty.find((f) => f.name.replace("Dr. ", "") === p.owner);
      addProject(p.title, owner.id, p.stage, p.tag, p.date.slice(0, 2), 1);
    }
    let n = 7;
    for (const f of faculty)
      while (activeCounts.get(f.id) < f.projects) {
        addProject(
          `Fictional research initiative ${String(n++).padStart(2, "0")}`,
          f.id,
          2,
          f.area,
          26,
          0,
        );
      }
    const leave = run(
      "INSERT INTO leave_requests(faculty_id,term_id,starts_on,ends_on,release_hours,reason) VALUES(?,?,?,?,?,?)",
      5,
      term.id,
      `${base}-23`,
      `${base}-27`,
      24,
      "Fictional field research visit",
    );
    run(
      "INSERT INTO approvals(term_id,title,kind,leave_request_id,due_on) VALUES(?,?,'Research leave',?,?)",
      term.id,
      "Research leave · Dr. Tara Example",
      Number(leave.lastInsertRowid),
      `${base}-20`,
    );
    for (let i = 0; i < 6; i++)
      run(
        "INSERT INTO approvals(term_id,title,kind,project_id,due_on) VALUES(?,?,?,?,?)",
        term.id,
        `Fictional ${i < 2 ? "ethics" : "grant"} review ${i + 1}`,
        i < 2 ? "Ethics" : "Grant",
        projectIds[i],
        `${base}-${i === 0 ? "18" : String(24 + (i % 3))}`,
      );
    for (const [title, detail, day] of [
      ["Seed grant proposals", "4 proposals · Internal review", "18"],
      ["Ethics committee review", "2 submissions · Approval needed", "20"],
      ["Research progress reports", "6 projects · Faculty update", "24"],
    ])
      run(
        "INSERT INTO deadlines(term_id,title,detail,due_on) VALUES(?,?,?,?)",
        term.id,
        title,
        detail,
        `${base}-${day}`,
      );
    for (const [code, title, detail, person, severity] of [
      [
        "load",
        "Three teaching loads over norm",
        "Up to 36 h above · Plan ready",
        1,
        "high",
      ],
      [
        "clash",
        "Two sessions, one room",
        "Monday, 09:00 · Room B-201",
        1,
        "high",
      ],
      [
        "leave",
        "Research leave needs approval",
        `Dr. Tara Example · Due 20 ${term.id === 1 ? "Nov" : "Feb"}`,
        5,
        "medium",
      ],
    ])
      run(
        "INSERT INTO alerts(term_id,code,title,detail,faculty_id,severity) VALUES(?,?,?,?,?,?)",
        term.id,
        code,
        title,
        detail,
        person,
        severity,
      );
    const plan = Number(
      run(
        "INSERT INTO rebalance_plans(term_id,title) VALUES(?,?)",
        term.id,
        "Three compatible course moves",
      ).lastInsertRowid,
    );
    for (const m of moves)
      run(
        "INSERT INTO rebalance_moves(plan_id,assignment_id,from_faculty_id,to_faculty_id,hours) VALUES(?,?,?,?,?)",
        plan,
        aid(m.course),
        m.from,
        m.to,
        m.hours,
      );
    if (term.id === 1) {
      for (let i = 0; i < 38; i++)
        run(
          "INSERT INTO publications(faculty_id,project_id,title,journal,published_on) VALUES(?,?,?,?,?)",
          (i % 10) + 1,
          projectIds[i % projectIds.length],
          `Fictional publication ${i + 1}`,
          "Demo research journal",
          `2026-${String((i % 10) + 1).padStart(2, "0")}-15`,
        );
      for (let i = 0; i < 30; i++)
        run(
          "INSERT INTO publications(faculty_id,title,journal,published_on) VALUES(?,?,?,?)",
          (i % 10) + 1,
          `Fictional prior-year publication ${i + 1}`,
          "Demo research journal",
          "2025-10-15",
        );
    }
  }
  run(
    "INSERT INTO funding_agencies VALUES(1,'Fictional Research Foundation'),(2,'Demo Innovation Fund')",
  );
  for (let i = 1; i <= 4; i++)
    run(
      "INSERT INTO grants VALUES(?,?,?,?,?,?)",
      i,
      i,
      (i % 2) + 1,
      i * 250000,
      "Approved",
      "2026-11-24",
    );
  for (let i = 1; i <= 6; i++)
    run(
      "INSERT INTO phd_scholars VALUES(?,?,?,?,?)",
      i,
      `Scholar ${["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"][i - 1]} Demo`,
      i,
      i,
      "Coursework",
    );
  run(
    "INSERT INTO app_settings VALUES('selected_term','1'),('theme','light'),('profile','{\"name\":\"S. Demo\",\"role\":\"Dean (Research)\",\"initials\":\"SD\"}')",
  );
}
