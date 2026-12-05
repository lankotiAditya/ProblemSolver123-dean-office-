import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { researchApi } from "./server/vite-plugin.mjs";
export default defineConfig({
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
        "**/server/**",
        "**/.research/**",
      ],
    },
  },
  preview: { host: "127.0.0.1" },
});
