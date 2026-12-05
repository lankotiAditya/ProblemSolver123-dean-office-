// Deployment values come from the host, never from forwarded request headers.
export function serverConfig(env = process.env) {
  const publicOrigins = [
    ...new Set([env.PUBLIC_ORIGIN, env.RENDER_EXTERNAL_URL].filter(Boolean)),
  ].map((value) => {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      throw new Error(
        "PUBLIC_ORIGIN must be a complete http(s) origin without a path or credentials.",
      );
    }
    return url.origin;
  });
  const port = Number(env.PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be between 1 and 65535.");
  return { host: env.HOST || "127.0.0.1", port, publicOrigins };
}
