import { defineConfig } from "@playwright/test";

// Port 3000 is often taken by the PKLball+ dev server on this machine, so both
// the app and the tests follow PORT (default 3000) instead of hard-coding it.
const port = process.env.PORT ?? "3000";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  use: { baseURL },
  webServer: {
    command: `npm run dev -- -p ${port}`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
