const ref = (name) => ({ $ref: "#/components/schemas/" + name });
const integer = (description, min = 1, max) => ({
  type: "integer",
  minimum: min,
  ...(max !== undefined ? { maximum: max } : {}),
  description,
});
const string = (description, maxLength, minLength) => ({
  type: "string",
  description,
  ...(maxLength ? { maxLength } : {}),
  ...(minLength ? { minLength } : {}),
});
const obj = (properties, required = []) => ({
  type: "object",
  properties,
  ...(required.length ? { required } : {}),
});
const array = (items) => ({ type: "array", items });
const id = integer("Positive database record ID.");
const bool = { type: "boolean" };
const date = { type: "string", format: "date" };
const categories = [
  "IOM",
  "Bill",
  "Payment proof",
  "Request letter",
  "Quotation",
  "Signed copy",
];
const types = [
  "Seed-money reimbursement",
  "Books and resources",
  "Purchase approval",
  "General IOM",
];
const base = {
  termId: {
    ...id,
    description: "Academic term ID from GET /api/dashboard.",
    example: 1,
  },
  expectedVersion: {
    ...integer(
      "Current dashboard version. Refresh after every successful mutation; stale writes return 409.",
      0,
    ),
    example: 0,
  },
};
const bodySchema = (properties = {}, required = []) =>
  obj({ ...base, ...properties }, ["termId", "expectedVersion", ...required]);
const errorResponses = Object.fromEntries(
  [400, 403, 404, 409, 413, 415, 500].map((status) => [
    status,
    {
      description: {
        400: "Invalid fields, document prerequisites or unavailable workflow action.",
        403: "Untrusted hostname or cross-origin request.",
        404: "Requested record, table or route not found.",
        409: "Stale revision, insufficient capacity or conflicting business state. Reload current data before retrying.",
        413: "Body exceeds 16 KiB (8 MiB for office routes); individual attachments are limited to 5 MiB decoded.",
        415: "POST requests must use application/json.",
        500: "Unexpected server error.",
      }[status],
      content: { "application/json": { schema: ref("Error") } },
    },
  ]),
);
const success = (schema, description = "Successful response.") => ({
  description,
  content: { "application/json": { schema } },
});
const pathId = (name) => ({ name, in: "path", required: true, schema: id });
const queryTerm = (required) => ({
  name: "term",
  in: "query",
  required,
  schema: { ...id, example: 1 },
  description:
    "Academic term; optional dashboard reads default to the selected term.",
});
const paths = {};
function get(path, tag, summary, schema, parameters = [], description = "") {
  paths[path] = {
    get: {
      tags: [tag],
      summary,
      description,
      operationId: "get" + path.replaceAll(/[^a-zA-Z0-9]/g, ""),
      parameters,
      responses: { 200: success(schema), ...errorResponses },
    },
  };
}
function post(
  path,
  tag,
  summary,
  schema,
  example,
  parameters = [],
  description = "",
) {
  paths[path] = {
    post: {
      tags: [tag],
      summary,
      description,
      operationId: "post" + path.replaceAll(/[^a-zA-Z0-9]/g, ""),
      parameters,
      requestBody: {
        required: true,
        content: { "application/json": { schema, example } },
      },
      responses: {
        200: success(
          path === "/api/settings" ? ref("Ok") : ref("Dashboard"),
          "Saved state. Business mutations return the refreshed dashboard, operationId and optional created-record ID.",
        ),
        ...errorResponses,
      },
    },
  };
}
const schemas = {
  Error: obj({ error: { type: "string" } }, ["error"]),
  Ok: obj({ ok: bool }, ["ok"]),
  Term: obj(
    {
      id,
      label: string("Term label"),
      starts_on: date,
      ends_on: date,
      reference_date: date,
    },
    ["id", "label", "reference_date"],
  ),
  Faculty: obj(
    {
      id,
      name: { type: "string" },
      initials: { type: "string" },
      area: { type: "string" },
      teaching: { type: "number" },
      research: { type: "number" },
      norm: { type: "number" },
      projects: { type: "integer" },
      courses: array({ type: "string" }),
    },
    ["id", "name", "teaching", "research"],
  ),
  Project: obj(
    {
      id,
      title: { type: "string" },
      stage: integer(
        "Proposal=0, Funded=1, In progress=2, Under review=3, Published=4.",
        0,
        4,
      ),
      tag: { type: "string" },
      owner: { type: "string" },
      date: { type: "string" },
    },
    ["id", "title", "stage"],
  ),
  SeedAccount: obj(
    {
      id,
      faculty_id: { ...id, nullable: true },
      owner_name: { type: "string" },
      funding_year: { type: "string" },
      allotted: integer("INR", 0),
      spent: integer("INR", 0),
      committed: integer("INR", 0),
      available: {
        type: "integer",
        description: "Allotted − spent − committed, across all academic terms.",
      },
    },
    ["id", "allotted", "spent", "committed", "available"],
  ),
  OfficeDocument: obj(
    {
      id,
      request_id: id,
      category: { type: "string", enum: categories },
      filename: { type: "string" },
      mime: { type: "string" },
      size: integer("Decoded bytes", 1),
      version: id,
      replaces_id: { ...id, nullable: true },
      current: integer("1=current version, 0=retained older version.", 0, 1),
      checked: integer("1=manually checked by office.", 0, 1),
      uploaded_at: { type: "string", format: "date-time" },
    },
    ["id", "category", "filename", "current", "checked"],
  ),
  OfficeEvent: obj({
    id,
    request_id: id,
    action: { type: "string" },
    note: { type: "string" },
    from_status: { type: "string", nullable: true },
    to_status: { type: "string" },
    created_at: { type: "string", format: "date-time" },
  }),
  OfficeRequest: obj(
    {
      id,
      code: { type: "string" },
      term_id: id,
      unit_id: id,
      unit: { type: "string" },
      type: { type: "string", enum: types },
      subject: { type: "string" },
      description: { type: "string" },
      requester_name: { type: "string" },
      faculty_id: { ...id, nullable: true },
      seed_account_id: { ...id, nullable: true },
      amount: integer("Whole INR", 0),
      source: { type: "string", enum: ["Email", "Hard copy", "Portal"] },
      source_reference: { type: "string" },
      due_on: date,
      status: {
        type: "string",
        enum: [
          "Received",
          "Needs information",
          "Ready for Dean",
          "With Director",
          "Approved",
          "Signed",
          "With Finance",
          "With Purchase",
          "Completed",
          "Declined",
        ],
      },
      director_required: integer("0 or 1", 0, 1),
      director_approved: integer("0 or 1", 0, 1),
      paper_signature_required: integer("0 or 1", 0, 1),
      required: array({ type: "string" }),
      documents: array(ref("OfficeDocument")),
      missing: array({ type: "string" }),
      unchecked: array({ type: "string" }),
      blockers: array({ type: "string" }),
      account: { allOf: [ref("SeedAccount")], nullable: true },
      nextAction: { type: "string" },
      events: array(ref("OfficeEvent")),
    },
    ["id", "code", "subject", "status", "documents", "blockers", "nextAction"],
  ),
  OfficeData: obj(
    {
      requests: array(ref("OfficeRequest")),
      accounts: array(ref("SeedAccount")),
      units: array(obj({ id, name: { type: "string" } })),
      categories: array({ type: "string" }),
      requestTypes: array({ type: "string" }),
    },
    ["requests", "accounts", "units"],
  ),
  Dashboard: obj(
    {
      version: integer(
        "Latest business revision; use as expectedVersion on the next change.",
        0,
      ),
      institution: { type: "object" },
      profile: { type: "object" },
      theme: { type: "string", enum: ["light", "dark"] },
      term: ref("Term"),
      terms: array(ref("Term")),
      people: array(ref("Faculty")),
      projects: array(ref("Project")),
      sessions: array({ type: "object" }),
      alerts: array({ type: "object" }),
      deadlines: array({ type: "object" }),
      leaveRequests: array(
        obj({ id, facultyId: id, hours: { type: "number" } }),
      ),
      plan: { type: "object" },
      stats: { type: "object" },
      office: ref("OfficeData"),
      undo: {
        type: "object",
        nullable: true,
        properties: { id, message: { type: "string" } },
      },
      operationId: id,
      requestId: id,
      projectId: id,
    },
    ["version", "term", "people", "office"],
  ),
  Assignment: obj(
    {
      id: {
        ...id,
        description:
          "Existing assignment ID for an update; omit for a new section.",
      },
      facultyId: id,
      hours: integer("Teaching hours", 1, 360),
      section: string(
        "Unique section name; letters, numbers, spaces and hyphens.",
        12,
        1,
      ),
    },
    ["facultyId", "hours", "section"],
  ),
  Records: obj(
    {
      version: integer(
        "Send this as recordsVersion as well as expectedVersion.",
        0,
      ),
      departments: array(obj({ id, name: { type: "string" } })),
      faculty: array(
        obj({
          id,
          name: { type: "string" },
          initials: { type: "string" },
          departmentId: id,
          department: { type: "string" },
          teaching: { type: "number" },
          research: { type: "number" },
          links: { type: "object" },
        }),
      ),
      courses: array(
        obj({
          id,
          title: { type: "string" },
          departmentId: id,
          department: { type: "string" },
          programme: { type: "string" },
          assignments: array(ref("Assignment")),
          links: { type: "object" },
        }),
      ),
      projects: array(
        obj({
          id,
          title: { type: "string" },
          stage: { type: "integer" },
          tag: { type: "string" },
          dueOn: date,
          featured: integer("0 or 1", 0, 1),
          facultyId: id,
          owner: { type: "string" },
          links: { type: "object" },
        }),
      ),
    },
    ["version", "departments", "faculty", "courses", "projects"],
  ),
  Table: obj(
    {
      name: { type: "string" },
      count: integer("Rows", 0),
      columns: array({
        type: "object",
        description: "SQLite PRAGMA table_info metadata.",
      }),
      foreignKeys: array({
        type: "object",
        description: "SQLite PRAGMA foreign_key_list metadata.",
      }),
    },
    ["name", "count", "columns", "foreignKeys"],
  ),
  TableRows: obj(
    {
      name: { type: "string" },
      page: integer("Page", 1),
      pageSize: { type: "integer", enum: [25] },
      total: integer("Rows", 0),
      rows: array({ type: "object", additionalProperties: true }),
    },
    ["name", "page", "pageSize", "total", "rows"],
  ),
};
get(
  "/api/health",
  "Overview",
  "Check server and database health",
  obj(
    {
      ok: bool,
      database: { type: "string", enum: ["SQLite"] },
      fictional: bool,
    },
    ["ok", "database", "fictional"],
  ),
);
get(
  "/api/dashboard",
  "Overview",
  "Read dashboard and current revision",
  ref("Dashboard"),
  [queryTerm(false)],
  "Start here before any business write. All changes share one global revision. Refresh this response after a change or a 409 conflict.",
);
get(
  "/api/records",
  "Records",
  "Read editable faculty, courses and projects",
  ref("Records"),
  [queryTerm(true)],
  "Use this response version for both recordsVersion and expectedVersion on record create/update/delete.",
);
get(
  "/api/database/tables",
  "Database",
  "Inspect all database tables",
  obj({ tables: array(ref("Table")) }, ["tables"]),
);
get(
  "/api/database/tables/{name}",
  "Database",
  "Read a table page",
  ref("TableRows"),
  [
    {
      name: "name",
      in: "path",
      required: true,
      schema: { type: "string", example: "faculty" },
      description: "Existing, allowlisted SQLite table name.",
    },
    {
      name: "page",
      in: "query",
      schema: integer("1-based page number, 25 rows per page.", 1, 100000),
    },
  ],
);
paths["/api/database/schema"] = {
  get: {
    tags: ["Database"],
    summary: "Download SQL schema",
    operationId: "downloadDatabaseSchema",
    responses: {
      200: {
        description: "SQL schema attachment.",
        content: { "text/plain": { schema: { type: "string" } } },
      },
      ...errorResponses,
    },
  },
};
paths["/api/office/documents/{id}"] = {
  get: {
    tags: ["Documents"],
    summary: "Download original document",
    operationId: "downloadOfficeDocument",
    parameters: [pathId("id")],
    responses: {
      200: {
        description:
          "Original stored bytes, including retained earlier versions.",
        headers: { "Content-Disposition": { schema: { type: "string" } } },
        content: Object.fromEntries(
          [
            "application/pdf",
            "image/png",
            "image/jpeg",
            "text/plain",
            "message/rfc822",
          ].map((mime) => [
            mime,
            { schema: { type: "string", format: "binary" } },
          ]),
        ),
      },
      ...errorResponses,
    },
  },
};
post(
  "/api/settings",
  "Overview",
  "Save theme or selected term",
  obj({ termId: id, theme: { type: "string", enum: ["light", "dark"] } }),
  { theme: "dark" },
  [],
  "Settings do not use expectedVersion and are not business Undo operations. Only termId and theme are accepted.",
);
const commonExample = { termId: 1, expectedVersion: 0 };
const recordFields = {
  faculty: {
    name: string("Faculty name", 100, 2),
    departmentId: id,
    research: integer("Research hours this term", 0, 600),
  },
  courses: {
    title: string("Course title", 160, 2),
    departmentId: id,
    programme: string("Programme", 40, 1),
    assignments: { ...array(ref("Assignment")), maxItems: 20 },
  },
  projects: {
    title: string("Project title", 160, 3),
    tag: string("Research area", 60, 1),
    dueOn: date,
    stage: integer("Pipeline stage", 0, 4),
    featured: integer("Show in pipeline", 0, 1),
    facultyId: id,
  },
};
const recordExamples = {
  faculty: { name: "Dr. Swagger Demo", departmentId: 1, research: 120 },
  courses: {
    title: "Swagger demo course",
    departmentId: 1,
    programme: "Demo programme",
    assignments: [],
  },
  projects: {
    title: "Swagger demo research project",
    tag: "Demo research",
    dueOn: "2026-12-20",
    stage: 0,
    featured: 1,
    facultyId: 1,
  },
};
for (const [entity, fields] of Object.entries(recordFields)) {
  const schema = bodySchema(
    {
      recordsVersion: {
        ...integer("Catalogue revision; must equal expectedVersion.", 0),
        example: 0,
      },
      ...fields,
    },
    ["recordsVersion", ...Object.keys(fields)],
  );
  const example = {
    ...commonExample,
    recordsVersion: 0,
    ...recordExamples[entity],
  };
  post(
    "/api/records/" + entity,
    "Records",
    "Create " + entity + " record",
    schema,
    example,
  );
  post(
    "/api/records/" + entity + "/{id}/update",
    "Records",
    "Update " + entity + " record",
    schema,
    example,
    [pathId("id")],
    "Profile/course metadata is global; workload/assignments/projects are term-specific. An update supplies every required field, not a partial patch.",
  );
  post(
    "/api/records/" + entity + "/{id}/delete",
    "Records",
    "Delete " + entity + " record",
    bodySchema(
      {
        recordsVersion: integer("Catalogue revision", 0),
        confirmed: { type: "boolean", enum: [true] },
        ...(entity === "faculty"
          ? {
              replacementId: {
                ...id,
                description:
                  "Required when this faculty leads projects or supervises scholars.",
              },
            }
          : {}),
      },
      ["recordsVersion", "confirmed"],
    ),
    { ...commonExample, recordsVersion: 0, confirmed: true },
    [pathId("id")],
    "Read dependency counts in GET /api/records first. Deletion is transactional and the latest business change can be undone.",
  );
}
post(
  "/api/plans/apply",
  "Workload",
  "Apply rebalance plan",
  bodySchema(),
  commonExample,
);
post(
  "/api/courses/assign",
  "Workload",
  "Assign supplementary teaching",
  bodySchema(
    {
      facultyId: id,
      hours: integer("Hours drawn from available research capacity", 1, 60),
    },
    ["facultyId", "hours"],
  ),
  { ...commonExample, facultyId: 8, hours: 12 },
);
post(
  "/api/leave/approve",
  "Workload",
  "Approve pending research leave",
  bodySchema({ facultyId: id }, ["facultyId"]),
  { ...commonExample, facultyId: 5 },
);
post(
  "/api/projects",
  "Research",
  "Create a quick proposal",
  bodySchema({ facultyId: id, title: string("Proposal title", 160, 3) }, [
    "facultyId",
    "title",
  ]),
  { ...commonExample, facultyId: 1, title: "Fictional Swagger proposal" },
  [],
  "For full project metadata, use POST /api/records/projects instead.",
);
post(
  "/api/projects/{id}/stage",
  "Research",
  "Move research project stage",
  bodySchema({ stage: integer("Pipeline stage", 0, 4) }, ["stage"]),
  { ...commonExample, stage: 1 },
  [pathId("id")],
);
post(
  "/api/timetable/resolve",
  "Workload",
  "Resolve timetable clash",
  bodySchema(),
  commonExample,
);
post(
  "/api/undo",
  "Overview",
  "Undo latest business operation",
  bodySchema({ operationId: id }, ["operationId"]),
  { ...commonExample, operationId: 1 },
  [],
  "Only the most recent non-undone business operation may be restored. Use dashboard.undo.id and the current dashboard.version.",
);
post(
  "/api/demo",
  "Workload",
  "Trigger demo workload alert or timetable clash",
  bodySchema(
    { action: { type: "string", enum: ["new-alert", "show-clash"] } },
    ["action"],
  ),
  { ...commonExample, action: "new-alert" },
);
post(
  "/api/office/intake",
  "Office workflow",
  "Register an incoming request",
  bodySchema(
    {
      unitId: id,
      type: { type: "string", enum: types },
      requester: string(
        "Requester; use facultyId for a seed reimbursement.",
        120,
        1,
      ),
      facultyId: id,
      accountId: id,
      amount: integer(
        "Whole INR; reimbursements must be positive.",
        0,
        100000000,
      ),
      subject: string("Subject", 180, 1),
      description: string("Details", 2000),
      source: { type: "string", enum: ["Email", "Hard copy", "Portal"] },
      sourceReference: string(
        "Email reference or physical file location",
        240,
        1,
      ),
      dueOn: date,
      emailText: string(
        "Optional original email; Email source only.",
        10000,
        1,
      ),
      directorRequired: bool,
      paperSignature: bool,
      additionalRequired: array({
        type: "string",
        enum: categories.filter((c) => c !== "Signed copy"),
      }),
    },
    [
      "unitId",
      "type",
      "amount",
      "subject",
      "source",
      "sourceReference",
      "dueOn",
    ],
  ),
  {
    ...commonExample,
    unitId: 3,
    type: "Books and resources",
    requester: "Swagger Demo coordinator",
    amount: 1200,
    subject: "Fictional management book request",
    source: "Email",
    sourceReference: "swagger-demo@example.invalid",
    dueOn: "2026-12-20",
    emailText: "Fictional demo request. Please provide management books.",
    directorRequired: false,
    paperSignature: false,
  },
  [],
  "Seed-money reimbursement requires a matching facultyId/accountId and IOM, bill and payment proof. Other requests require requester. Books need a request letter; purchases and general IOMs need an IOM. Documents are uploaded separately; emailText is stored as an unchecked request-letter attachment.",
);
post(
  "/api/office/account",
  "Seed funds",
  "Create faculty seed account",
  bodySchema(
    {
      facultyId: id,
      amount: integer("Initial allotment in INR", 0, 100000000),
    },
    ["facultyId", "amount"],
  ),
  { ...commonExample, facultyId: 11, amount: 100000 },
  [],
  "Use a faculty ID with no existing seed account. The current prototype funding year is 2026–27.",
);
post(
  "/api/office/allot/{id}",
  "Seed funds",
  "Update seed-fund allotment",
  bodySchema(
    { amount: integer("New total allotment, not an increment.", 0, 100000000) },
    ["amount"],
  ),
  { ...commonExample, amount: 100000 },
  [pathId("id")],
  "ID is a seed-account ID. Cannot reduce below spent + committed.",
);
post(
  "/api/office/upload/{id}",
  "Documents",
  "Upload or replace document",
  bodySchema(
    {
      category: { type: "string", enum: categories },
      filename: string("Filename without path separators", 180, 1),
      mime: {
        type: "string",
        enum: [
          "application/pdf",
          "image/png",
          "image/jpeg",
          "text/plain",
          "message/rfc822",
        ],
      },
      content: {
        type: "string",
        format: "byte",
        description:
          "Base64-encoded file contents. Maximum 5 MiB decoded. Send JSON, not multipart/form-data.",
      },
      replaceId: {
        ...id,
        description:
          "Current document ID in the same category; replacement retains the old version and requires a new office check.",
      },
    },
    ["category", "filename", "mime", "content"],
  ),
  {
    ...commonExample,
    category: "Payment proof",
    filename: "fictional-demo.txt",
    mime: "text/plain",
    content: "RklDVElPTkFMIGRlbW8gcGF5bWVudCBwcm9vZg==",
  },
  [pathId("id")],
  "ID is the request ID. Editable at Received/Needs information/Ready for Dean; Approved requests accept Signed copy only. PDF/PNG/JPEG bytes are checked against the declared format. Replacing a Ready document returns the request to Received.",
);
post(
  "/api/office/check/{id}",
  "Documents",
  "Toggle manual document check",
  bodySchema({ documentId: id }, ["documentId"]),
  { ...commonExample, documentId: 1 },
  [pathId("id")],
  "ID is the request ID. Toggles checked on a current document, not an older version. Ready requests return to Received when a check changes.",
);
export const officeActions = {
  ready: [
    "Mark ready for Dean",
    "Received, Needs information or Ready for Dean. All required documents must exist and be checked; seed balance must be sufficient.",
    false,
  ],
  approve: [
    "Record Dean approval",
    "Ready for Dean only. Required Director approval must be recorded first. Reserves seed funds.",
    true,
  ],
  director: [
    "Forward to Director",
    "Ready for Dean only, documents and funds checked. Sets Director approval required and reserves funds.",
    true,
  ],
  directorApprove: [
    "Record Director approval",
    "With Director only. Record the real decision reference; returns to Ready for Dean while retaining the reservation.",
    true,
  ],
  directorReturn: [
    "Record Director return",
    "With Director only; returns to Needs information and releases the reservation.",
    true,
  ],
  signature: [
    "Record paper signature",
    "Approved only. Upload and manually check a Signed copy first. This saves a record, not an electronic signature.",
    true,
  ],
  finance: [
    "Forward reimbursement to Finance",
    "Approved or Signed seed reimbursement only. Required paper signature must already be recorded.",
    true,
  ],
  purchase: [
    "Forward request to Purchase",
    "Approved or Signed non-reimbursement only. Required paper signature must already be recorded.",
    true,
  ],
  complete: [
    "Record payment or purchase completion",
    "With Finance or With Purchase only. Seed reimbursements create one ledger expense from the confirmed reference and release the reservation; no money is transferred.",
    true,
  ],
  file: [
    "Return approved general IOM to branch",
    "Approved or Signed General IOM only, with required paper signature recorded; marks Completed.",
    true,
  ],
  return: [
    "Request documents or clarification",
    "Received, Needs information, Ready for Dean, Approved, Signed, With Finance or With Purchase. Returns to Needs information and clears Director approval.",
    true,
  ],
  decline: [
    "Decline request",
    "Received, Needs information, Ready for Dean or Approved. Releases reserved funds.",
    true,
  ],
};
for (const [action, [summary, description, noteRequired]] of Object.entries(
  officeActions,
))
  post(
    "/api/office/" + action + "/{id}",
    "Office workflow",
    summary,
    bodySchema(
      { note: string("Decision note or reference", 2000, 1) },
      noteRequired ? ["note"] : [],
    ),
    {
      ...commonExample,
      ...(noteRequired
        ? { note: "Fictional demo decision reference SWAGGER-01" }
        : {}),
    },
    [pathId("id")],
    description + " ID is the office request ID.",
  );
export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "IIM Lucknow · Dean office demo API",
    version: "1.0.0",
    description:
      "Node + SQLite API for the fictional research and document-approval prototype. No authentication. All writes persist to the database used by this server. Start with GET /api/dashboard; send its term.id and version as termId and expectedVersion. Refresh after each change. Record CRUD additionally requires recordsVersion from GET /api/records?term=1. Office actions enforce document, funding and workflow prerequisites. Times and sample dates are fictional; replace examples with current IDs from GET responses.",
  },
  servers: [
    {
      url: "/",
      description: "Current app origin (development, preview or production)",
    },
  ],
  tags: [
    { name: "Overview", description: "State, revisions, settings and Undo." },
    {
      name: "Office workflow",
      description: "Register, review, route and complete documents.",
    },
    {
      name: "Documents",
      description:
        "Base64 JSON uploads, manual office checks and original downloads.",
    },
    {
      name: "Seed funds",
      description: "Shared faculty seed accounts and allotments.",
    },
    { name: "Records", description: "Faculty, courses and research projects." },
    {
      name: "Workload",
      description: "Teaching, leave, rebalance and timetable tools.",
    },
    { name: "Research", description: "Quick proposals and pipeline stages." },
    { name: "Database", description: "Read-only table/schema inspection." },
  ],
  paths,
  components: { schemas },
};
