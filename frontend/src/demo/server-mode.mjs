// Keeps browser-only backend emulation out of the normal Node-backed build.
export function browserResponse() {
  throw Error("Browser demo mode is not enabled.");
}
export function resetDemo() {
  throw Error("Browser demo mode is not enabled.");
}
