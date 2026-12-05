import { createHash } from "node:crypto";
export const categories = [
  "IOM",
  "Bill",
  "Payment proof",
  "Request letter",
  "Quotation",
  "Signed copy",
];
export const requestTypes = [
  "Seed-money reimbursement",
  "Books and resources",
  "Purchase approval",
  "General IOM",
];
export const reservedStatuses = [
  "With Director",
  "Approved",
  "Signed",
  "With Finance",
  "With Purchase",
];
export function putFile(db, content, mime) {
  const buffer = Buffer.from(content, "base64"),
    id = createHash("sha256").update(buffer).update(mime).digest("hex");
  db.prepare(
    "INSERT OR IGNORE INTO office_files(id,content,mime,size) VALUES(?,?,?,?)",
  ).run(id, content, mime, buffer.length);
  return id;
}
export function accountBalances(db) {
  return db
    .prepare("SELECT * FROM seed_accounts ORDER BY owner_name")
    .all()
    .map((a) => {
      const spent = db
        .prepare(
          "SELECT coalesce(sum(amount),0) n FROM seed_ledger WHERE account_id=?",
        )
        .get(a.id).n;
      const committed = db
        .prepare(
          `SELECT coalesce(sum(amount),0) n FROM office_requests WHERE seed_account_id=? AND (status IN (${reservedStatuses.map(() => "?")}) OR (status='Ready for Dean' AND director_approved=1))`,
        )
        .get(a.id, ...reservedStatuses).n;
      return {
        ...a,
        spent,
        committed,
        available: a.allotted - spent - committed,
      };
    });
}
export function officeData(db, termId) {
  const accounts = accountBalances(db);
  const requests = db
    .prepare(
      "SELECT r.*,u.name unit FROM office_requests r JOIN office_units u ON u.id=r.unit_id WHERE term_id=? ORDER BY r.id DESC",
    )
    .all(termId)
    .map((r) => {
      const documents = db
        .prepare(
          "SELECT d.*,f.size,f.mime FROM office_documents d JOIN office_files f ON f.id=d.file_id WHERE request_id=? ORDER BY d.id DESC",
        )
        .all(r.id);
      const required = JSON.parse(r.required_categories);
      const missing = required.filter(
        (c) => !documents.some((d) => d.current && d.category === c),
      );
      const unchecked = required.filter((c) =>
        documents.some((d) => d.current && d.category === c && !d.checked),
      );
      const account = accounts.find((a) => a.id === r.seed_account_id) ?? null;
      const available = account
        ? account.available +
          (reservedStatuses.includes(r.status) ||
          (r.status === "Ready for Dean" && r.director_approved)
            ? r.amount
            : 0)
        : null;
      const blockers = [
        ...missing.map((c) => `Add ${c.toLowerCase()}`),
        ...unchecked.map((c) => `Check ${c.toLowerCase()}`),
        ...(account && r.amount > available
          ? ["Seed balance is insufficient"]
          : []),
      ];
      const nextAction = blockers.length
        ? blockers[0]
        : {
            Received: "Mark ready for Dean",
            "Needs information": "Mark ready for Dean",
            "Ready for Dean":
              r.director_required && !r.director_approved
                ? "Forward to Director"
                : "Review and approve",
            "With Director": "Record Director decision",
            Approved: r.paper_signature_required
              ? "Add signed copy"
              : r.type === "General IOM"
                ? "Return approved file"
                : r.type === "Seed-money reimbursement"
                  ? "Forward to Finance"
                  : "Forward to Purchase",
            Signed:
              r.type === "General IOM"
                ? "Return signed file"
                : r.type === "Seed-money reimbursement"
                  ? "Forward to Finance"
                  : "Forward to Purchase",
            "With Finance": "Record reimbursement paid",
            "With Purchase": "Record purchase completed",
            Completed: "Filed and complete",
            Declined: "Decision recorded",
          }[r.status];
      return {
        ...r,
        required,
        documents,
        missing,
        unchecked,
        blockers,
        account,
        nextAction,
        events: db
          .prepare(
            "SELECT * FROM office_events WHERE request_id=? ORDER BY id DESC",
          )
          .all(r.id),
      };
    });
  return {
    requests,
    accounts,
    units: db.prepare("SELECT * FROM office_units").all(),
    categories,
    requestTypes,
  };
}
export function seedOffice(db) {
  ["Consultancy", "Research", "MDP"].forEach((n, i) =>
    db.prepare("INSERT INTO office_units VALUES(?,?)").run(i + 1, n),
  );
  const people = db.prepare("SELECT * FROM faculty ORDER BY id").all();
  for (const f of people) {
    db.prepare(
      "INSERT INTO seed_accounts(id,faculty_id,owner_name,funding_year,allotted) VALUES(?,?,?,?,?)",
    ).run(f.id, f.id, f.name, "2026–27", 100000);
    db.prepare(
      "INSERT INTO seed_ledger(account_id,amount,reference,created_at) VALUES(?,?,?,?)",
    ).run(
      f.id,
      18000 + f.id * 1000,
      "DEMO earlier expenditure",
      "2026-10-10T09:00:00Z",
    );
  }
  const rows = [
    [
      2,
      0,
      "Seed-money reimbursement",
      12600,
      "Conference registration reimbursement",
      "Email",
      "Ready for Dean",
      false,
      false,
      ["IOM", "Bill", "Payment proof"],
    ],
    [
      3,
      null,
      "Books and resources",
      18500,
      "Management books for the executive cohort",
      "Email",
      "Ready for Dean",
      false,
      false,
      ["Request letter"],
    ],
    [
      1,
      null,
      "Purchase approval",
      32000,
      "Fieldwork recording equipment",
      "Hard copy",
      "Received",
      false,
      false,
      ["IOM", "Quotation"],
    ],
    [
      2,
      2,
      "Seed-money reimbursement",
      8400,
      "Survey subscriptions: payment proof needed",
      "Hard copy",
      "Needs information",
      false,
      false,
      ["IOM", "Bill", "Payment proof"],
    ],
    [
      3,
      null,
      "Books and resources",
      48000,
      "Case manuals for the November programme",
      "Email",
      "With Director",
      true,
      false,
      ["Request letter"],
    ],
    [
      2,
      1,
      "Seed-money reimbursement",
      24500,
      "Dataset access: approved, signature pending",
      "Hard copy",
      "Approved",
      false,
      true,
      ["IOM", "Bill", "Payment proof"],
    ],
    [
      1,
      null,
      "Purchase approval",
      15600,
      "Analysis software for a consultancy study",
      "Email",
      "With Purchase",
      false,
      false,
      ["IOM"],
    ],
    [
      2,
      3,
      "Seed-money reimbursement",
      7600,
      "Research travel: awaiting Finance confirmation",
      "Hard copy",
      "With Finance",
      false,
      false,
      ["IOM", "Bill", "Payment proof"],
    ],
    [
      3,
      null,
      "General IOM",
      0,
      "Executive programme resource permission",
      "Hard copy",
      "Signed",
      false,
      true,
      ["IOM"],
    ],
    [
      2,
      null,
      "General IOM",
      0,
      "Permission to host a research methods workshop",
      "Email",
      "Received",
      false,
      false,
      ["IOM"],
    ],
    [
      2,
      4,
      "Seed-money reimbursement",
      5000,
      "Pilot study printing reimbursement",
      "Hard copy",
      "Completed",
      false,
      false,
      ["IOM", "Bill", "Payment proof"],
    ],
    [
      1,
      null,
      "General IOM",
      0,
      "Duplicate stationery request",
      "Email",
      "Declined",
      false,
      false,
      ["IOM"],
    ],
  ];
  const terms = db.prepare("SELECT * FROM academic_terms").all();
  for (const term of terms)
    for (const [index, row] of rows.entries()) {
      const [
        unit,
        person,
        type,
        amount,
        subject,
        source,
        status,
        director,
        paper,
        required,
      ] = row;
      const f = person === null ? null : people[person],
        now = term.reference_date + "T09:00:00Z";
      const result = db
        .prepare(
          `INSERT INTO office_requests(code,term_id,unit_id,type,requester_name,faculty_id,seed_account_id,amount,subject,description,source,source_reference,due_on,created_at,status,director_required,paper_signature_required,required_categories) VALUES(${Array(18).fill("?")})`,
        )
        .run(
          `DEMO-${term.id}-${String(index + 1).padStart(3, "0")}`,
          term.id,
          unit,
          type,
          f?.name ??
            (unit === 3 ? "Demo MDP coordinator" : "Demo branch coordinator"),
          f?.id ?? null,
          f?.id ?? null,
          amount,
          subject,
          "Fictional request for testing the office workflow. No real expenditure or signature.",
          source,
          source === "Email"
            ? `demo-${index + 1}@example.invalid`
            : `Cabinet B · demo file ${index + 1}`,
          term.reference_date,
          now,
          status,
          Number(director),
          Number(paper),
          JSON.stringify(required),
        );
      const id = Number(result.lastInsertRowid);
      for (const category of [
        ...required,
        ...(status === "Signed" ? ["Signed copy"] : []),
      ]) {
        if (
          (index === 2 && category === "Quotation") ||
          (index === 3 && category === "Payment proof")
        )
          continue;
        const content = Buffer.from(
          `FICTIONAL DEMO DOCUMENT\n${subject}\n${category}\nThis is a sample placeholder, not an official bill, payment receipt or signature.`,
        ).toString("base64");
        const fid = putFile(db, content, "text/plain");
        db.prepare(
          "INSERT INTO office_documents(request_id,category,file_id,filename,version,checked,uploaded_at) VALUES(?,?,?,?,1,?,?)",
        ).run(
          id,
          category,
          fid,
          `demo-${category.toLowerCase().replaceAll(" ", "-")}.txt`,
          index === 9 ? 0 : 1,
          now,
        );
      }
      db.prepare(
        "INSERT INTO office_events(request_id,action,note,to_status,created_at) VALUES(?,?,?,?,?)",
      ).run(
        id,
        "Registered",
        "Fictional sample imported into the demo register.",
        status,
        now,
      );
      if (status === "Completed")
        db.prepare(
          "INSERT INTO seed_ledger(account_id,request_id,amount,reference,created_at) VALUES(?,?,?,?,?)",
        ).run(f.id, id, amount, `DEMO paid ${id}`, now);
    }
}
