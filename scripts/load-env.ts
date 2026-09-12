import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Shared bootstrap for maintenance scripts: existing nonempty values win,
 * followed by .env.local, then .env. Keep the scripts' original literal parser
 * so quoted values, whitespace and empty-value fallbacks keep their meaning.
 */
export function loadScriptEnv(
  directory = process.cwd(),
  environment: NodeJS.ProcessEnv = process.env
): void {
  for (const file of [".env.local", ".env"]) {
    const envPath = resolve(directory, file);
    if (!existsSync(envPath)) continue;
    for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match && !environment[match[1]]) environment[match[1]] = match[2];
    }
  }
}
