import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next.js resolves `@/*` from tsconfig paths; vitest does not read tsconfig,
  // so anything under test that imports a sibling by alias - templates.ts, the
  // API routes - fails to load without this. Kept identical to the tsconfig
  // mapping so the two cannot drift.
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: { include: ["src/**/*.test.ts", "scripts/**/*.test.ts"], environment: "node" },
});
