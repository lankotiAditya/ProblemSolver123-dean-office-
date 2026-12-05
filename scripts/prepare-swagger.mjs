import { createRequire } from "node:module";
import { mkdir, copyFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const source = dirname(require.resolve("swagger-ui-dist/package.json"));
const target = fileURLToPath(
  new URL("../backend/docs/assets/", import.meta.url),
);
await mkdir(target, { recursive: true });
for (const file of ["swagger-ui.css", "swagger-ui-bundle.js", "LICENSE", "swagger-ui-bundle.js.LICENSE.txt"])
  await copyFile(join(source, file), join(target, file));
console.log("Prepared local Swagger UI assets.");
