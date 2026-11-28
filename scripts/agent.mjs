#!/usr/bin/env node
/**
 * Runs the agent command line (v2/src/agent/cli.ts) from the TypeScript source,
 * through Vite's module loader: no build step, nothing generated to keep in sync.
 * Usage: npm run agent -- help
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let code = 1;
try {
  const { main } = await server.ssrLoadModule("/v2/src/agent/cli.ts");
  code = await main(process.argv.slice(2), {
    readFile: (path) => readFile(path, "utf8"),
    readStdin: async () => {
      const chunks = [];
      for await (const chunk of process.stdin) chunks.push(chunk);
      return Buffer.concat(chunks).toString("utf8");
    },
    out: (text) => process.stdout.write(`${text}\n`),
    err: (text) => process.stderr.write(`${text}\n`),
  });
} finally {
  await server.close();
}
process.exit(code);
