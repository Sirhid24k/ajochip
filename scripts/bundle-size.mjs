#!/usr/bin/env node
// Checks web/dist against the DeWEB bundle budget in docs/TAPEOUT_INTERFACE.md §5.6
// and estimates what publishing it on X Layer costs. Run after `pnpm --filter @ajochip/web build`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Budget (raw bytes: DeWEB stores and serves files uncompressed).
const MAX_TOTAL_BYTES = 500_000;
const MAX_FILE_BYTES = 300_000;
const MAX_FILES = 20;

// Measured on an X Layer fork, 2026-11-23 (contracts/test/fork/TapeOutFlow.t.sol).
const CHUNK_BYTES = 24_000; // SiteRegistry chunk limit
const GAS_PER_BYTE = 230; // storage plus calldata, per stored byte
const GAS_PER_FILE = 300_000; // putFile overhead
const GAS_PER_EXTRA_CHUNK = 170_000; // appendChunk overhead (Tape Pool's fitted figure; ours measured lower)
const GAS_PRICE_WEI = 20_000_001n; // eth_gasPrice on X Layer; read it again before publishing

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist');

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

let files;
try {
  files = walk(dist);
} catch {
  console.error(`No build found at ${dist}. Run: pnpm --filter @ajochip/web build`);
  process.exit(1);
}

let total = 0;
let totalGzip = 0;
let chunks = 0;
let gas = 0;
const problems = [];

for (const file of files) {
  const bytes = readFileSync(file);
  const name = relative(dist, file).replaceAll('\\', '/');
  const fileChunks = Math.max(1, Math.ceil(bytes.length / CHUNK_BYTES));
  total += bytes.length;
  totalGzip += gzipSync(bytes).length;
  chunks += fileChunks;
  gas += bytes.length * GAS_PER_BYTE + GAS_PER_FILE + (fileChunks - 1) * GAS_PER_EXTRA_CHUNK;
  console.log(`${String(bytes.length).padStart(9)} bytes  ${String(fileChunks).padStart(3)} chunk(s)  ${name}`);
  if (bytes.length > MAX_FILE_BYTES) problems.push(`${name} is ${bytes.length} bytes (limit ${MAX_FILE_BYTES})`);
  if (!/^[\x21-\x7e]+$/.test(name)) problems.push(`${name}: file names must be printable ASCII`);
  if (name.endsWith('.map')) problems.push(`${name}: do not publish source maps`);
}

if (total > MAX_TOTAL_BYTES) problems.push(`total is ${total} bytes (limit ${MAX_TOTAL_BYTES})`);
if (files.length > MAX_FILES) problems.push(`${files.length} files (limit ${MAX_FILES})`);

const okb = Number(BigInt(gas) * GAS_PRICE_WEI) / 1e18;
console.log('');
console.log(`files            ${files.length} (limit ${MAX_FILES})`);
console.log(`raw size         ${total} bytes (limit ${MAX_TOTAL_BYTES})`);
console.log(`gzipped          ${totalGzip} bytes (hosted mirror only)`);
console.log(`transactions     ${chunks} chunk writes`);
console.log(`estimated gas    ${gas.toLocaleString('en-US')}`);
console.log(`estimated cost   ${okb.toFixed(6)} OKB at ${GAS_PRICE_WEI} wei/gas, plus the one-time 0.08 OKB container fee`);

if (problems.length > 0) {
  console.error('\nOver budget:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('\nWithin budget.');
