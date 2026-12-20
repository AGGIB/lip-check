#!/usr/bin/env node
// Runs a TypeScript dev script (eval/*.ts, video/*.ts) through Vite's module runner, so the script can import the
// app's own modules (extensionless imports, JSON) with no extra toolchain. The entry must export `main(args)`.
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const [entry, ...args] = process.argv.slice(2);
if (!entry) {
  console.error('usage: node scripts/run-ts.mjs <entry.ts> [...args]');
  process.exit(2);
}

const { module } = await runnerImport(resolve(entry), { configFile: false, logLevel: 'error' });
if (typeof module.main !== 'function') {
  console.error(`${entry} must export a main(args) function`);
  process.exit(2);
}
await module.main(args);
