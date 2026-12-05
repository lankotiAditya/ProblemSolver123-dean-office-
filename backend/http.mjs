import { openapi } from "./docs/openapi.mjs";
import { documentationResponse } from "./docs/ui.mjs";
import { serverConfig } from "./config.mjs";
import { officeChange } from "./office.mjs";
import { records, manageRecord } from "./records.mjs";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ApiError,
  check,
  integer,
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
  demoAction,
} from "./db.mjs";
const json = (res, status, value) => {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(value));
};
async function body(req) {
  check(
    req.headers["content-type"]?.split(";")[0] === "application/json",
    "Send a JSON request body.",
    415,
  );
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    check(
      Buffer.byteLength(text) <=
        (req.url?.includes("/api/office/") ? 8 * 1024 * 1024 : 16384),
      "Request body is too large.",
      413,
    );
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ApiError(400, "The request contains invalid JSON.");
  }
  check(
    value && typeof value === "object" && !Array.isArray(value),
    "The request body must be a JSON object.",
  );
  return value;
}
export function apiHandler(
  db,
  { publicOrigins = serverConfig().publicOrigins } = {},
) {
  const trusted = publicOrigins.map((origin) => new URL(origin));
  return async (req, res, next) => {
    if (!req.url?.startsWith("/api/")) {
      if (next) return next();
      return json(res, 404, { error: "Endpoint not found." });
    }
    try {
      const url = new URL(
        req.url,
        "http://" + (req.headers.host || "localhost"),
      );
      const publicSite = trusted.find((site) => site.host === url.host);
      check(
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
          publicSite,
        "This hostname is not configured. Set PUBLIC_ORIGIN to your deployed URL.",
        403,
      );
      if (req.headers.origin)
        check(
          req.headers.origin === (publicSite?.origin ?? url.origin),
          "Cross-origin requests are not allowed.",
          403,
        );
      if (req.method === "GET") {
        if (url.pathname === "/api/openapi.json")
          return json(res, 200, openapi);
        if (await documentationResponse(url.pathname, res)) return;
        const documentMatch = url.pathname.match(
          /^\/api\/office\/documents\/(\d+)$/,
        );
        if (documentMatch) {
          const doc = db
            .prepare(
              "SELECT d.filename,f.* FROM office_documents d JOIN office_files f ON f.id=d.file_id WHERE d.id=?",
            )
            .get(Number(documentMatch[1]));
          check(doc, "Document not found.", 404);
          res.writeHead(200, {
            "Content-Type": doc.mime,
            "Content-Disposition": `attachment; filename="document"; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          });
          return res.end(Buffer.from(doc.content, "base64"));
        }
        if (url.pathname === "/api/health")
          return json(res, 200, {
            ok: true,
            database: "SQLite",
            fictional: true,
          });
        if (url.pathname === "/api/dashboard") {
          const term = url.searchParams.get("term");
          return json(
            res,
            200,
            dashboard(
              db,
              term === null ? undefined : integer(Number(term), "Term"),
            ),
          );
        }
        if (url.pathname === "/api/records")
          return json(
            res,
            200,
            records(db, integer(Number(url.searchParams.get("term")), "Term")),
          );
        if (url.pathname === "/api/database/tables")
          return json(res, 200, { tables: tables(db) });
        if (url.pathname === "/api/database/schema") {
          const definitions = db
            .prepare(
              "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type DESC,rowid",
            )
            .all()
            .map((r) => r.sql + ";")
            .join("\n\n");
          res.writeHead(200, {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition":
              'attachment; filename="research-desk-schema.sql"',
            "Cache-Control": "no-store",
          });
          return res.end(
            "-- Fictional local demo database schema\n" + definitions,
          );
        }
        const table = url.pathname.match(
          /^\/api\/database\/tables\/([a-z_]+)$/,
        );
        if (table)
          return json(
            res,
            200,
            tableRows(
              db,
              table[1],
              url.searchParams.has("page")
                ? Number(url.searchParams.get("page"))
                : 1,
            ),
          );
        throw new ApiError(404, "Endpoint not found.");
      }
      check(
        req.method === "POST",
        "Use GET for reads and POST for changes.",
        405,
      );
      const data = await body(req);
      if (url.pathname === "/api/settings") {
        check(
          Object.keys(data).every((k) => ["termId", "theme"].includes(k)),
          "Unknown settings field.",
        );
        if (data.termId !== undefined) {
          integer(data.termId, "Term");
          check(
            db
              .prepare("SELECT id FROM academic_terms WHERE id=?")
              .get(data.termId),
            "Academic term not found.",
            404,
          );
        }
        if (data.theme !== undefined)
          check(
            ["light", "dark"].includes(data.theme),
            "Theme must be light or dark.",
          );
        db.exec("BEGIN IMMEDIATE");
        try {
          if (data.termId !== undefined)
            db.prepare(
              "UPDATE app_settings SET value=? WHERE key='selected_term'",
            ).run(String(data.termId));
          if (data.theme !== undefined)
            db.prepare("UPDATE app_settings SET value=? WHERE key='theme'").run(
              data.theme,
            );
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
        return json(res, 200, { ok: true });
      }
      const termId = integer(data.termId, "Term");
      const expected = integer(data.expectedVersion, "Version", 0);
      let result;
      const recordRoute = url.pathname.match(
        /^\/api\/records\/(faculty|courses|projects)(?:\/(\d+)\/(update|delete))?$/,
      );
      const officeRoute = url.pathname.match(
        /^\/api\/office\/(intake|account|allot|file|ready|upload|check|approve|director|directorApprove|directorReturn|signature|finance|purchase|complete|return|decline)(?:\/(\d+))?$/,
      );
      if (officeRoute)
        result = officeChange(
          db,
          termId,
          expected,
          officeRoute[1],
          officeRoute[2] ? Number(officeRoute[2]) : null,
          data,
        );
      else if (recordRoute)
        result = manageRecord(
          db,
          termId,
          expected,
          recordRoute[1],
          recordRoute[3] ?? "create",
          recordRoute[2] ? Number(recordRoute[2]) : null,
          data,
        );
      else if (url.pathname === "/api/plans/apply")
        result = applyPlan(db, termId, expected);
      else if (url.pathname === "/api/courses/assign")
        result = assignCourse(db, termId, expected, data);
      else if (url.pathname === "/api/leave/approve")
        result = approveLeave(db, termId, expected, data);
      else if (url.pathname === "/api/projects")
        result = addProject(db, termId, expected, data);
      else if (/^\/api\/projects\/\d+\/stage$/.test(url.pathname))
        result = moveProject(
          db,
          termId,
          expected,
          Number(url.pathname.split("/")[3]),
          data.stage,
        );
      else if (url.pathname === "/api/timetable/resolve")
        result = resolveClash(db, termId, expected);
      else if (url.pathname === "/api/undo")
        result = undoOperation(db, termId, expected, data.operationId);
      else if (url.pathname === "/api/demo")
        result = demoAction(db, termId, expected, data.action);
      else throw new ApiError(404, "Endpoint not found.");
      json(res, 200, result);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      json(res, error.status ?? 500, {
        error: error.status
          ? error.message
          : "The change could not be saved. Please try again.",
      });
    }
  };
}
export function createAppServer(db, options = {}) {
  const api = apiHandler(db, options);
  const root = resolve("dist");
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".webp": "image/webp",
    ".png": "image/png",
    ".svg": "image/svg+xml",
  };
  return createServer((req, res) => {
    if (req.url?.startsWith("/api/")) return api(req, res);
    void (async () => {
      try {
        const path = decodeURIComponent(
          new URL(req.url, "http://localhost").pathname,
        );
        let file = resolve(root, "." + path);
        check(
          file.startsWith(root + sep) || file === root,
          "File not found.",
          404,
        );
        try {
          if (!(await stat(file)).isFile()) file = resolve(root, "index.html");
        } catch {
          file = resolve(root, "index.html");
        }
        const bytes = await readFile(file);
        res.writeHead(200, {
          "Content-Type": mime[extname(file)] ?? "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
        });
        res.end(bytes);
      } catch {
        res.writeHead(404);
        res.end("Run npm run build before starting the production server.");
      }
    })();
  });
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  const config = serverConfig();
  const db = openDatabase();
  const server = createAppServer(db, config);
  server.listen(config.port, config.host, () =>
    console.log(
      `Dean office + SQLite listening on ${config.host}:${config.port}`,
    ),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      server.close(() => {
        db.close();
        process.exit(0);
      }),
    );
}
