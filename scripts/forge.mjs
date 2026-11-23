#!/usr/bin/env node
// Runs `forge` inside contracts/ with the repo-root .env loaded.
// Usage: node scripts/forge.mjs [--fork] <forge args...>
//   --fork  selects the Foundry "fork" profile (X Layer mainnet fork tests only).
// Finds forge on PATH, or in ~/.foundry/bin when it is not on PATH.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile); // values are never printed

const env = { ...process.env };
env.XLAYER_RPC_URL ||= 'https://rpc.xlayer.tech';

const args = process.argv.slice(2);
const forkAt = args.indexOf('--fork');
if (forkAt !== -1) {
  args.splice(forkAt, 1);
  env.FOUNDRY_PROFILE = 'fork';
}

const exe = process.platform === 'win32' ? 'forge.exe' : 'forge';
const local = join(homedir(), '.foundry', 'bin', exe);
const onPath = spawnSync(exe, ['--version'], { stdio: 'ignore' }).status === 0;
const forge = onPath ? exe : local;
if (!onPath && !existsSync(local)) {
  console.error('forge not found. Install Foundry: https://book.getfoundry.sh/getting-started/installation');
  process.exit(1);
}

const result = spawnSync(forge, args, { cwd: join(root, 'contracts'), env, stdio: 'inherit' });
process.exit(result.status ?? 1);
