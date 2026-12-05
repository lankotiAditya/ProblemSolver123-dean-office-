// Browser build aliases only. The Node backend continues to use native modules.
import { sha256 } from "@noble/hashes/sha2.js";
export function createHash(algorithm) {
  if (algorithm !== "sha256") throw Error("Unsupported demo hash");
  const hash = sha256.create();
  return {
    update(value) {
      hash.update(
        typeof value === "string" ? new TextEncoder().encode(value) : value,
      );
      return this;
    },
    digest() {
      return Array.from(hash.digest(), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
    },
  };
}
export class DatabaseSync {
  constructor() {
    throw Error("Native SQLite is unavailable in the browser demo.");
  }
}
export function readFileSync() {
  throw Error("Filesystem reads are unavailable in the browser demo.");
}
export function mkdirSync() {}
export const dirname = (value) =>
  String(value).split("/").slice(0, -1).join("/");
export const resolve = (...parts) => parts.join("/");
