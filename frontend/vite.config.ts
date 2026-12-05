import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { researchApi } from "../backend/vite-plugin.mjs";
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  build: { outDir: "../dist", emptyOutDir: true },
  plugins: [react(), tailwindcss(), researchApi()],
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
});
