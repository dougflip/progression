/**
 * The agent's command line (run through `npm run agent -- …`, see scripts/agent.mjs):
 *
 *   link [file | -] [--local | --base URL]   check agent JSON and print its link
 *   check [file | -]                          check only, print the summary
  show [file | -]                           check, then print each section's drum grid and bass
  expand [file | -]                         print a backing track as the song JSON it generates
 *   show [file | -]                           check, then print each section's parts
 *   expand [file | -]                         a backing track as the song it generates
 *   schema                                    print the JSON Schema
 *
 * I/O is injected so tests drive it without a process. Returns the exit code.
 */

import { assertNever } from "../model/types";
import { compactJson, expandEnvelope } from "./expand";
import { agentJsonSchema } from "./jsonSchema";
import { APP_URLS, checkJson, formatSummary, makeLink, problemText } from "./link";
import { showParts } from "./show";

export interface CliIo {
  readFile(path: string): Promise<string>;
  readStdin(): Promise<string>;
  out(text: string): void;
  err(text: string): void;
}

export const USAGE = `Usage: npm run agent -- <command>

  link [file | -] [--local | --base URL]   check song/backing-track JSON, print its link
  check [file | -]                          check only, print the summary
  schema                                    print the JSON Schema

file: an envelope ({ version, doc, practice? }) or a bare doc; "-" or none reads stdin.
--local opens the dev server (${APP_URLS.local}); default ${APP_URLS.deployed}`;

type Command =
  | { kind: "link"; file: string | undefined; base: string }
  | { kind: "check"; file: string | undefined }
  | { kind: "show"; file: string | undefined }
  | { kind: "expand"; file: string | undefined }
  | { kind: "schema" }
  | { kind: "help" }
  | { kind: "usageError"; message: string };

export function parseArgs(argv: readonly string[]): Command {
  const [name, ...rest] = argv;
  let base: string = APP_URLS.deployed;
  const files: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg === "--local") base = APP_URLS.local;
    else if (arg === "--base") {
      const url = rest[++i];
      if (!url) return { kind: "usageError", message: "--base needs a URL" };
      base = url.endsWith("/") ? url : `${url}/`;
    } else if (arg.startsWith("--"))
      return { kind: "usageError", message: `unknown option ${arg}` };
    else files.push(arg);
  }
  if (files.length > 1) return { kind: "usageError", message: "give one file" };
  const file = files[0] === "-" ? undefined : files[0];

  switch (name) {
    case "link":
      return { kind: "link", file, base };
    case "check":
    case "show":
    case "expand":
      return { kind: name, file };
    case "schema":
      return { kind: "schema" };
    case undefined:
    case "help":
    case "--help":
    case "-h":
      return { kind: "help" };
    default:
      return { kind: "usageError", message: `unknown command "${name}"` };
  }
}

export async function main(argv: readonly string[], io: CliIo): Promise<number> {
  const command = parseArgs(argv);
  const read = async (file: string | undefined): Promise<string | undefined> => {
    try {
      return await (file === undefined ? io.readStdin() : io.readFile(file));
    } catch (e) {
      io.err(`Can't read ${file ?? "stdin"}: ${(e as Error).message}`);
      return undefined;
    }
  };

  switch (command.kind) {
    case "help":
      io.out(USAGE);
      return 0;
    case "usageError":
      io.err(`${command.message}\n\n${USAGE}`);
      return 2;
    case "schema":
      io.out(JSON.stringify(agentJsonSchema(), null, 2));
      return 0;
    case "check":
    case "show":
    case "expand": {
      const text = await read(command.file);
      if (text === undefined) return 1;
      const checked = checkJson(text);
      if (!checked.ok) {
        io.err(problemText(checked.problem));
        return 1;
      }
      io.out(
        command.kind === "check"
          ? formatSummary(checked.summary)
          : command.kind === "show"
            ? `${formatSummary(checked.summary)}\n\n${showParts(checked.envelope)}`
            : compactJson(expandEnvelope(checked.envelope)),
      );
      return 0;
    }
    case "link": {
      const text = await read(command.file);
      if (text === undefined) return 1;
      const result = await makeLink(text, command.base);
      if (!result.ok) {
        io.err(problemText(result.problem));
        return 1;
      }
      io.out(`${formatSummary(result.summary)}\n\n${result.url}`);
      return 0;
    }
    default:
      return assertNever(command);
  }
}
