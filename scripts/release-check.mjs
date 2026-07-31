import { spawnSync } from "node:child_process";

const includeE2E = process.argv.includes("--e2e");
const releaseDistDir = process.env.RELEASE_CHECK_DIST_DIR ?? ".next-release";
const releasePort = process.env.RELEASE_CHECK_PORT ?? "3017";

const checks = [
  ["Lint", "npm", ["run", "lint"]],
  ["Unit tests", "npm", ["test"]],
  ["Production build", "npm", ["run", "build"], { NEXT_DIST_DIR: releaseDistDir }],
  ["Production dependency audit", "npm", ["audit", "--omit=dev", "--audit-level=high"]],
];

if (includeE2E) {
  checks.push([
    "End-to-end tests",
    "npx",
    ["playwright", "test"],
    {
      PLAYWRIGHT_USE_PRODUCTION: "1",
      PORT: releasePort,
      PLAYWRIGHT_BASE_URL: `http://localhost:${releasePort}`,
      NEXT_DIST_DIR: releaseDistDir,
    },
  ]);
}

for (const [label, command, args, extraEnv = {}] of checks) {
  console.log(`\n=== ${label} ===`);
  const executable =
    process.platform === "win32" ? (process.env.ComSpec ?? "cmd.exe") : command;
  const executableArgs =
    process.platform === "win32"
      ? ["/d", "/s", "/c", `${command} ${args.join(" ")}`]
      : args;
  const result = spawnSync(executable, executableArgs, {
    cwd: process.cwd(),
    env: { ...process.env, ...extraEnv },
    stdio: "inherit",
  });

  if (result.error) {
    console.error(`${label} could not start: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`${label} failed with exit code ${result.status ?? "unknown"}.`);
    process.exit(result.status ?? 1);
  }
}

console.log(`\nRelease checks passed${includeE2E ? ", including E2E" : ""}.`);
