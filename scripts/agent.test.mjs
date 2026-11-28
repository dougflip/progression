/**
 * The real script end to end: Vite loads the TypeScript CLI and it prints a link.
 * (The CLI's behaviour is tested in v2/src/agent/; this guards the runner.)
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = (...args) => promisify(execFile)("node", ["scripts/agent.mjs", ...args]);

describe("npm run agent", () => {
  it("links a fixture from the TypeScript source", { timeout: 20_000 }, async () => {
    const { stdout } = await run("link", "v2/fixtures/starter-i-vi-ii-v.json");
    expect(stdout).toMatch(/^Backing track "I vi ii V"[^]*\nhttps:\/\/[^\s]+\/v2\/\?s=[\w-]+\n$/);
  });

  it("exits 1 with the problem on stderr", { timeout: 20_000 }, async () => {
    const error = await run("check", "package.json").catch((e) => e);
    expect(error.code).toBe(1);
    expect(error.stderr).toMatch(/^Doesn't match the schema:/);
  });
});
