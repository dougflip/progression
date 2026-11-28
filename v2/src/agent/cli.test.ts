import { describe, expect, it } from "vitest";
import { main, parseArgs, type CliIo } from "./cli";
import { agentJsonSchema } from "./jsonSchema";
import { APP_URLS } from "./link";

const STARTER = "v2/fixtures/starter-i-vi-ii-v.json";
const FILES: Record<string, string> = {
  [STARTER]: JSON.stringify((await import("../../fixtures/starter-i-vi-ii-v.json")).default),
};

function fakeIo(stdin = "") {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    readFile: async (path) => {
      const text = FILES[path];
      if (text === undefined) throw new Error("no such file");
      return text;
    },
    readStdin: async () => stdin,
    out: (t) => void out.push(t),
    err: (t) => void err.push(t),
  };
  return { io, out, err };
}

describe("parseArgs", () => {
  it.each([
    [["link", "a.json"], { kind: "link", file: "a.json", base: APP_URLS.deployed }],
    [["link", "-", "--local"], { kind: "link", file: undefined, base: APP_URLS.local }],
    [["link", "--base", "http://x/v2"], { kind: "link", file: undefined, base: "http://x/v2/" }],
    [["check"], { kind: "check", file: undefined }],
    [["schema"], { kind: "schema" }],
    [[], { kind: "help" }],
    [["link", "--base"], { kind: "usageError", message: "--base needs a URL" }],
    [["link", "--nope"], { kind: "usageError", message: "unknown option --nope" }],
    [["link", "a", "b"], { kind: "usageError", message: "give one file" }],
    [["make"], { kind: "usageError", message: 'unknown command "make"' }],
  ])("%j", (argv, command) => {
    expect(parseArgs(argv)).toEqual(command);
  });
});

describe("main", () => {
  it("prints the summary and the link", async () => {
    const t = fakeIo();
    expect(await main(["link", STARTER], t.io)).toBe(0);
    expect(t.out[0]).toMatch(/^Backing track "I vi ii V" in C[^]*\n\nhttps:\/\/[^\s]+\?s=[\w-]+$/);
  });

  it("reads stdin, and fails with the problem on stderr", async () => {
    const t = fakeIo('{"version": 2, "doc": {"kind": "song"}}');
    expect(await main(["check"], t.io)).toBe(1);
    expect(t.out).toEqual([]);
    expect(t.err[0]).toMatch(/^Doesn't match the schema:/);
  });

  it("reports a file it can't read", async () => {
    const t = fakeIo();
    expect(await main(["check", "no-such-file.json"], t.io)).toBe(1);
    expect(t.err).toEqual(["Can't read no-such-file.json: no such file"]);
  });

  it("usage errors exit 2", async () => {
    const t = fakeIo();
    expect(await main(["nope"], t.io)).toBe(2);
    expect(t.err[0]).toMatch(/^unknown command "nope"\n\nUsage:/);
  });
});

describe("JSON Schema", () => {
  it("names every type and lists the sample sets", () => {
    const schema = agentJsonSchema() as { $ref: string; $defs: Record<string, { enum?: unknown }> };
    expect(schema.$ref).toBe("#/$defs/ShareEnvelope");
    expect(Object.keys(schema.$defs)).toEqual(
      expect.arrayContaining([
        "Song",
        "BackingTrack",
        "Section",
        "ChordEvent",
        "Patch",
        "Practice",
      ]),
    );
    expect(schema.$defs.SampleSetId?.enum).toEqual(
      expect.arrayContaining(["piano-v1", "bass-electric-v1"]),
    );
  });

  it("leaves out local-only types", () => {
    const defs = Object.keys((agentJsonSchema() as { $defs: object }).$defs);
    for (const local of ["LibraryStore", "LibraryItem", "Mix", "AppPrefs"]) {
      expect(defs).not.toContain(local);
    }
  });
});
