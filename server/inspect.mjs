import { writeFileSync, mkdirSync } from "node:fs";
import { openDatabase, tables, tableNames } from "./db.mjs";
const db = openDatabase();
const meta = tables(db);
console.table(
  meta.map((t) => ({
    table: t.name,
    rows: t.count,
    columns: t.columns.length,
  })),
);
mkdirSync("artifacts", { recursive: true });
let md = `# Research desk database\n\nSQLite · fictional demo data · schema version ${db.prepare("SELECT max(version) n FROM schema_migrations").get().n}\n\nOpen **View database** in the dashboard footer to browse live rows.\n\n| Table | Rows | Columns |\n|---|---:|---|\n`;
for (const t of meta)
  md += `| ${t.name} | ${t.count} | ${t.columns.map((c) => c.name + (c.pk ? " (PK)" : "")).join(", ")} |\n`;
writeFileSync("artifacts/database-schema.md", md);
if (process.argv.includes("--export"))
  writeFileSync(
    "artifacts/database-tables.json",
    JSON.stringify(
      Object.fromEntries(
        tableNames(db).map((name) => [
          name,
          db.prepare(`SELECT * FROM "${name}"`).all(),
        ]),
      ),
      null,
      2,
    ),
  );
db.close();
