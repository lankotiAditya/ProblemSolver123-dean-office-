import { openDatabase } from "./db.mjs";
import { apiHandler } from "./http.mjs";
export function researchApi() {
  return {
    name: "research-desk-sqlite-api",
    configureServer(server) {
      const db = openDatabase();
      server.middlewares.use(apiHandler(db));
      server.httpServer?.once("close", () => db.close());
    },
    configurePreviewServer(server) {
      const db = openDatabase();
      server.middlewares.use(apiHandler(db));
      server.httpServer?.once("close", () => db.close());
    },
  };
}
