import { defineConfig } from "@playwright/test";

// Port 3000 is often taken by the PKLball+ dev server on this machine, so both
// the app and the tests follow PORT (default 3000) instead of hard-coding it.
const port = process.env.PORT ?? "3000";
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${port}`;
const useProductionServer = process.env.PLAYWRIGHT_USE_PRODUCTION === "1";

export default defineConfig({
  testDir: "./e2e",
  // One worker. Against `next dev` the parallel default has several tests
  // waiting on the same route compiling for the first time, and whichever ones
  // lose that race fail on a timeout that has nothing to do with the app.
  workers: 1,
  use: { baseURL },
  webServer: {
    command: useProductionServer
      ? `npm run start -- -p ${port}`
      : `npm run dev -- -p ${port}`,
    url: baseURL,
    reuseExistingServer: !useProductionServer,
    timeout: 120_000,
  },
});
