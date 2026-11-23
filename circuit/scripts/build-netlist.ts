// Writes circuit/out/payout.netlist.hex and circuit/out/payout.meta.json, after proving by
// simulation that the encoded netlist equals the reference rule on all 256 inputs.
// Run: pnpm circuit:build
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { META_FILE, NETLIST_FILE, buildPayoutArtifact } from '../src/artifact.ts';
import { decide, outputByte } from '../src/rule.ts';
import { evalBytes } from '../src/sim.ts';
import { load } from '../src/tap02.ts';

const artifact = buildPayoutArtifact();
const { meta } = artifact;

// Check the bytes that will be taped out, not the in-memory netlist: decode them again first.
const decoded = load(artifact.bytes, meta.nIn, meta.nOut);
for (let bits = 0; bits < 256; bits++) {
  const out = evalBytes(decoded, Uint8Array.of(bits));
  const want = outputByte(decide(bits));
  if (out.length !== 1 || out[0] !== want) {
    console.error(`netlist disagrees with the rule on input 0x${bits.toString(16).padStart(2, '0')}`);
    process.exit(1);
  }
}

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'out');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, NETLIST_FILE), artifact.netlistText);
writeFileSync(join(outDir, META_FILE), artifact.metaText);

// Fees read from X Layer on 2026-11-23 (docs/TAPEOUT_INTERFACE.md §2). They can change:
// tape-out scripts must read them from the chain.
const TAPEOUT_FEE_OKB = 0.0013;
const NEW_PROCESSOR_BEM = 0.1;
const MINT_CALL_BEM = 0.01;
const OLD_PROCESSOR_MINT_CALL_OKB = 0.00066;
const EVAL_GAS_PER_GATE = 2_400;
const EVAL_GAS_CALL = 25_000;

const n = meta.nandCount;
console.log(`payout netlist: ${n} NAND, ${meta.nIn} inputs, ${meta.nOut} outputs, ${meta.bytes} bytes`);
console.log(`  matches the reference rule on all 256 inputs (simulated from the encoded bytes)`);
console.log(`  keccak256 ${meta.keccak256}`);
console.log(`  sha256    ${meta.sha256}`);
console.log(`  wrote ${join('circuit', 'out', NETLIST_FILE)} and ${join('circuit', 'out', META_FILE)}`);
console.log('');
console.log('tape-out cost estimate (fees as read on 2026-11-23; gas is extra, about 0.00003 OKB):');
console.log(
  `  own new processor:        ${NEW_PROCESSOR_BEM} BEM (create) + ${MINT_CALL_BEM} BEM (one mint call for ${n} NAND) + ${TAPEOUT_FEE_OKB} OKB`,
);
for (const [name, mintPrice] of [
  ['OrderGuard (#272)', 0.0001],
  ['Tape Pool Policy (#382)', 0.00001],
] as const) {
  const total = n * mintPrice + OLD_PROCESSOR_MINT_CALL_OKB + TAPEOUT_FEE_OKB;
  console.log(`  on ${name}: ${total.toFixed(5)} OKB (${n} × ${mintPrice} + ${OLD_PROCESSOR_MINT_CALL_OKB} mint fee + ${TAPEOUT_FEE_OKB})`);
}
console.log(`eval gas estimate: about ${(n * EVAL_GAS_PER_GATE + EVAL_GAS_CALL).toLocaleString('en-US')} per call`);
