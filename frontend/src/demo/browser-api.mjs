import initSqlJs from "sql.js";
import { Buffer } from "buffer";
import {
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
} from "../../../backend/db.mjs";
import { records, manageRecord } from "../../../backend/records.mjs";
import { officeChange } from "../../../backend/office.mjs";
import { openapi } from "../../../backend/docs/openapi.mjs";
globalThis.Buffer = Buffer;
const base = import.meta.env.BASE_URL;
const SQL = initSqlJs({ locateFile: () => base + "demo/sql-wasm.wasm" });
const storageName = "dean-office-browser-demo-v1";
let storagePromise;
function storage() {
  return (storagePromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(storageName, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("state");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        Error(
          "Browser storage is unavailable. Open this demo in a normal browser tab.",
        ),
      );
  }));
}
async function readSaved() {
  const db = await storage();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", "readonly"),
      req = tx.objectStore("state").get("database");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function save(bytes) {
  const db = await storage();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", "readwrite");
    tx.objectStore("state").put(bytes, "database");
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(
        Error(
          "The browser could not save this change. Free some browser storage and try again.",
        ),
      );
    tx.onabort = () =>
      reject(Error("The demo change was not saved. Please try again."));
  });
}
export async function resetDemo() {
  const db = await storage();
  await new Promise((resolve, reject) => {
    const tx = db.transaction("state", "readwrite");
    tx.objectStore("state").clear();
    tx.oncomplete = resolve;
    tx.onerror = reject;
  });
}
function wrapper(raw) {
  return {
    exec: (sql) => raw.run(sql),
    prepare(sql) {
      function query(args, first) {
        const statement = raw.prepare(sql);
        try {
          statement.bind(args);
          const result = [];
          while (statement.step()) {
            result.push(statement.getAsObject());
            if (first) break;
          }
          return first ? result[0] : result;
        } finally {
          statement.free();
        }
      }
      return {
        get: (...args) => query(args, true),
        all: (...args) => query(args, false),
        run(...args) {
          raw.run(sql, args);
          const changes = raw.getRowsModified();
          const id = raw.exec("SELECT last_insert_rowid()")[0].values[0][0];
          return { changes, lastInsertRowid: id };
        },
      };
    },
  };
}
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
function schema(db) {
  return db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type DESC,rowid",
    )
    .all()
    .map((r) => r.sql + ";")
    .join("\n\n");
}
async function handle(path, init = {}) {
  let raw;
  try {
    const lib = await SQL;
    let bytes = await readSaved();
    if (!bytes) {
      const response = await fetch(base + "demo/seed.sqlite");
      if (!response.ok)
        throw Error("The demo database could not load. Refresh this page.");
      bytes = new Uint8Array(await response.arrayBuffer());
      await save(bytes);
    }
    raw = new lib.Database(bytes);
    raw.run("PRAGMA foreign_keys=ON;");
    const db = wrapper(raw);
    const url = new URL(path, location.origin),
      method = init.method ?? "GET";
    if (method === "GET") {
      if (url.pathname === "/api/dashboard") {
        const state = dashboard(
          db,
          url.searchParams.has("term")
            ? Number(url.searchParams.get("term"))
            : undefined,
        );
        state.institution.logo_path = base + "assets/iiml-logo.webp";
        return json(state);
      }
      if (url.pathname === "/api/records")
        return json(records(db, Number(url.searchParams.get("term"))));
      if (url.pathname === "/api/health")
        return json({
          ok: true,
          database: "SQLite",
          storage: "this browser only",
          fictional: true,
        });
      if (url.pathname === "/api/database/tables")
        return json({ tables: tables(db) });
      if (url.pathname === "/api/database/schema")
        return new Response(schema(db), {
          headers: { "Content-Type": "text/plain" },
        });
      const table = url.pathname.match(/^\/api\/database\/tables\/([a-z_]+)$/);
      if (table)
        return json(
          tableRows(db, table[1], Number(url.searchParams.get("page") || 1)),
        );
      const document = url.pathname.match(/^\/api\/office\/documents\/(\d+)$/);
      if (document) {
        const doc = db
          .prepare(
            "SELECT f.content,f.mime FROM office_documents d JOIN office_files f ON f.id=d.file_id WHERE d.id=?",
          )
          .get(Number(document[1]));
        if (!doc) return json({ error: "Document not found." }, 404);
        return new Response(Buffer.from(doc.content, "base64"), {
          headers: { "Content-Type": doc.mime },
        });
      }
      if (url.pathname === "/api/openapi.json") return json(openapi);
      return json({ error: "Demo endpoint not found." }, 404);
    }
    if (method !== "POST") return json({ error: "Use GET or POST." }, 405);
    const data = JSON.parse(init.body),
      term = data.termId,
      version = data.expectedVersion;
    let result;
    const office = url.pathname.match(
      /^\/api\/office\/(intake|account|allot|file|ready|upload|check|approve|director|directorApprove|directorReturn|signature|finance|purchase|complete|return|decline)(?:\/(\d+))?$/,
    );
    const record = url.pathname.match(
      /^\/api\/records\/(faculty|courses|projects)(?:\/(\d+)\/(update|delete))?$/,
    );
    if (url.pathname === "/api/settings") {
      if (data.termId !== undefined) {
        if (
          !db
            .prepare("SELECT id FROM academic_terms WHERE id=?")
            .get(data.termId)
        )
          throw Error("Term not found.");
        db.prepare(
          "UPDATE app_settings SET value=? WHERE key='selected_term'",
        ).run(String(data.termId));
      }
      if (data.theme !== undefined) {
        if (!["light", "dark"].includes(data.theme))
          throw Error("Choose light or dark.");
        db.prepare("UPDATE app_settings SET value=? WHERE key='theme'").run(
          data.theme,
        );
      }
      result = { ok: true };
    } else if (office)
      result = officeChange(
        db,
        term,
        version,
        office[1],
        office[2] ? Number(office[2]) : null,
        data,
      );
    else if (record)
      result = manageRecord(
        db,
        term,
        version,
        record[1],
        record[3] ?? "create",
        record[2] ? Number(record[2]) : null,
        data,
      );
    else if (url.pathname === "/api/plans/apply")
      result = applyPlan(db, term, version);
    else if (url.pathname === "/api/courses/assign")
      result = assignCourse(db, term, version, data);
    else if (url.pathname === "/api/leave/approve")
      result = approveLeave(db, term, version, data);
    else if (url.pathname === "/api/projects")
      result = addProject(db, term, version, data);
    else if (/^\/api\/projects\/\d+\/stage$/.test(url.pathname))
      result = moveProject(
        db,
        term,
        version,
        Number(url.pathname.split("/")[3]),
        data.stage,
      );
    else if (url.pathname === "/api/timetable/resolve")
      result = resolveClash(db, term, version);
    else if (url.pathname === "/api/undo")
      result = undoOperation(db, term, version, data.operationId);
    else if (url.pathname === "/api/demo")
      result = demoAction(db, term, version, data.action);
    else return json({ error: "Demo endpoint not found." }, 404);
    await save(raw.export());
    if (result.institution)
      result.institution.logo_path = base + "assets/iiml-logo.webp";
    return json(result);
  } catch (error) {
    return json(
      { error: error.message || "This demo action failed. Please refresh." },
      error.status || 400,
    );
  } finally {
    raw?.close();
  }
}
let queue = Promise.resolve();
export function browserResponse(path, init) {
  const operation = () =>
    navigator.locks
      ? navigator.locks.request(storageName, () => handle(path, init))
      : handle(path, init);
  const next = queue.then(operation, operation);
  queue = next.catch(() => {});
  return next;
}
