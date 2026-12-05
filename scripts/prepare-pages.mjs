import { backup } from "node:sqlite";
import { mkdir, copyFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { openDatabase } from "../backend/db.mjs";
const root = fileURLToPath(
  new URL("../frontend/public/demo/", import.meta.url),
);
await mkdir(root, { recursive: true });
const db = openDatabase(":memory:");
try {
  await rm(join(root, "seed.sqlite"), { force: true });
  await backup(db, join(root, "seed.sqlite"));
} finally {
  db.close();
}
const require = createRequire(import.meta.url);
await copyFile(
  require.resolve("sql.js/dist/sql-wasm.wasm"),
  join(root, "sql-wasm.wasm"),
);
await writeFile(
  fileURLToPath(new URL("../frontend/public/.nojekyll", import.meta.url)),
  "",
);
console.log(
  "Prepared fresh fictional SQLite seed and local WebAssembly assets for GitHub Pages.",
);
