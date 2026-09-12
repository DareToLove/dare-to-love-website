import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadScriptEnv } from "./load-env";

describe("loadScriptEnv", () => {
  let directory: string;
  let environment: NodeJS.ProcessEnv;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "dtl-script-env-"));
    environment = {} as NodeJS.ProcessEnv;
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("keeps existing values and lets .env.local take precedence over .env", () => {
    environment.EXISTING = "shell";
    writeFileSync(join(directory, ".env.local"), "EXISTING=local\nSHARED=local\n");
    writeFileSync(join(directory, ".env"), "EXISTING=base\nSHARED=base\nFALLBACK=base\n");

    loadScriptEnv(directory, environment);

    expect(environment).toEqual({ EXISTING: "shell", SHARED: "local", FALLBACK: "base" });
  });

  it("tolerates either or both files being absent", () => {
    loadScriptEnv(directory, environment);
    expect(environment).toEqual({});

    writeFileSync(join(directory, ".env"), "BASE=present\n");
    loadScriptEnv(directory, environment);
    expect(environment).toEqual({ BASE: "present" });

    rmSync(join(directory, ".env"));
    writeFileSync(join(directory, ".env.local"), "LOCAL=present\n");
    loadScriptEnv(directory, environment);
    expect(environment).toEqual({ BASE: "present", LOCAL: "present" });
  });

  it("fills empty values but preserves a nonempty zero", () => {
    environment.EMPTY = "";
    environment.ZERO = "0";
    writeFileSync(join(directory, ".env.local"), "EMPTY=\nZERO=replaced\n");
    writeFileSync(join(directory, ".env"), "EMPTY=fallback\nSTILL_EMPTY=\n");

    loadScriptEnv(directory, environment);

    expect(environment).toEqual({ EMPTY: "fallback", ZERO: "0", STILL_EMPTY: "" });
  });

  it("keeps literal quotes, spaces, equals signs and escapes on Windows lines", () => {
    writeFileSync(
      join(directory, ".env.local"),
      'QUOTED="value"\r\nSPACES=  value  \r\nURL=https://example.test/?a=b=c\r\nCERT=line1\\nline2\r\n'
    );

    loadScriptEnv(directory, environment);

    expect(environment).toEqual({
      QUOTED: '"value"',
      SPACES: "  value  ",
      URL: "https://example.test/?a=b=c",
      CERT: "line1\\nline2",
    });
  });

  it("ignores comments and unsupported assignments and keeps the first value", () => {
    writeFileSync(
      join(directory, ".env"),
      "# comment\n\nlowercase=ignored\nexport EXPORTED=ignored\n SPACED=ignored\nINVALID-LABEL=ignored\nVALUE=first\nVALUE=second\n"
    );

    loadScriptEnv(directory, environment);

    expect(environment).toEqual({ VALUE: "first" });
  });
});
