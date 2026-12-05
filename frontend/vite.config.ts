import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { researchApi } from "../backend/vite-plugin.mjs";
export default defineConfig(({ mode }) => ({
  define: {
    "import.meta.env.VITE_BROWSER_DEMO": JSON.stringify(
      mode === "pages" ? "true" : "false",
    ),
  },
  resolve: {
    alias: [
      {
        find: "./demo/browser-api.mjs",
        replacement: fileURLToPath(
          new URL(
            mode === "pages"
              ? "./src/demo/browser-api.mjs"
              : "./src/demo/server-mode.mjs",
            import.meta.url,
          ),
        ),
      },
      ...(mode === "pages"
        ? ["node:sqlite", "node:fs", "node:path", "node:crypto"].map(
            (name) => ({
              find: name,
              replacement: fileURLToPath(
                new URL("./src/demo/runtime.mjs", import.meta.url),
              ),
            }),
          )
        : []),
    ],
  },
  root: fileURLToPath(new URL(".", import.meta.url)),
  build: { outDir: "../dist", emptyOutDir: true },
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === "pages" ? [] : [researchApi()]),
  ],
  server: {
    host: "127.0.0.1",
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        "**/database/**",
        "**/*.sqlite*",
        "**/backend/**",
        "**/tests/**",
        "**/.research/**",
      ],
    },
  },
  preview: { host: "127.0.0.1" },
}));
