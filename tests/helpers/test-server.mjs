import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "../../backend/db.mjs";
import { createAppServer } from "../../backend/http.mjs";
export async function testServer() {
  const directory = mkdtempSync(join(tmpdir(), "research-ui-"));
  const db = openDatabase(join(directory, "test.sqlite"));
  const server = createAppServer(db);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    db,
    async close() {
      await new Promise((r) => server.close(r));
      db.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
}
