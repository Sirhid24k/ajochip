// Captures real circuits and their `eval` results from X Layer mainnet into
// circuit/vectors/xlayer-chain.json, so the simulator can be checked offline against what the
// processor contracts actually return. Read-only: eth_call only, no key, no transaction.
// Run: pnpm --filter @ajochip/circuit capture:chain   (uses XLAYER_RPC_URL, default https://rpc.xlayer.tech)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode, fromHex, toHex } from '../src/tap02.ts';

const RPC = process.env.XLAYER_RPC_URL || 'https://rpc.xlayer.tech';
const CHAIN_ID = 196;

// Selectors: docs/TAPEOUT_INTERFACE.md §1.5 (TAP-02 §6).
const SEL_CIRCUIT_INFO = '084d60f1';
const SEL_NETLIST = '3fc4be56';
const SEL_EVAL = '934d06ea';

interface Target {
  name: string;
  processor: string;
  id: number;
  /** How many pseudo-random inputs to capture when the circuit has more than 8 inputs. */
  samples: number;
  /** Inputs that are always captured. */
  fixed?: string[];
}

const TARGETS: Target[] = [
  { name: 'OnlyTestXLayer #1 (XOR, 4 NAND)', processor: '0x839bdD6fa7A66416A609A735e11DE5411B98574e', id: 1, samples: 0 },
  { name: 'OrderGuard #21 (Fusebox Repeat Guard, 2 NAND)', processor: '0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355', id: 21, samples: 0 },
  {
    name: 'OrderGuard #15 (Fusebox Daily Cap, 108 NAND)',
    processor: '0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355',
    id: 15,
    samples: 48,
    fixed: ['0x0a0a32', '0x0a2932', '0x000000', '0xffffff'],
  },
  {
    name: 'Tape Pool Policy #1 (44 NAND)',
    processor: '0xdc76f123838b5398A173D215a2c8338Ad189C9a8',
    id: 1,
    samples: 48,
    fixed: ['0x800f', '0x0000', '0xff0f'],
  },
  {
    // 18 inputs and 9 outputs: checks packing across more than one input and output byte.
    name: 'Cerebr #16 (590 NAND, 9 outputs)',
    processor: '0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF',
    id: 16,
    samples: 40,
    fixed: ['0x000000', '0xffff03'],
  },
];

let rpcId = 0;
async function rpc(method: string, params: unknown[]): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(RPC, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
      });
      const body = (await res.json()) as { result?: string; error?: { message: string } };
      if (body.error) throw new Error(`${method}: ${body.error.message}`);
      if (typeof body.result !== 'string') throw new Error(`${method}: no result`);
      return body.result;
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

const word = (n: number | bigint): string => BigInt(n).toString(16).padStart(64, '0');
const call = (to: string, data: string, block: string): Promise<string> =>
  rpc('eth_call', [{ to, data: `0x${data}` }, block]);

/** Decodes a return value that is a single ABI `bytes`. */
function abiBytes(ret: string): Uint8Array {
  const raw = fromHex(ret);
  const length = Number(BigInt(toHex(raw.subarray(32, 64))));
  return raw.subarray(64, 64 + length);
}

function evalCalldata(id: number, inputs: Uint8Array): string {
  const padded = toHex(inputs).slice(2).padEnd(Math.ceil(inputs.length / 32) * 64, '0');
  return `${SEL_EVAL}${word(id)}${word(0x40)}${word(inputs.length)}${padded}`;
}

/** Deterministic pseudo-random bytes (xorshift32), so a re-capture asks the same questions. */
function sampler(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x & 0xff;
  };
}

const chainId = Number(BigInt(await rpc('eth_chainId', [])));
if (chainId !== CHAIN_ID) throw new Error(`expected chain ${CHAIN_ID}, RPC is on ${chainId}`);
const block = await rpc('eth_blockNumber', []);

const circuits = [];
for (const t of TARGETS) {
  const info = fromHex(await call(t.processor, `${SEL_CIRCUIT_INFO}${word(t.id)}`, block));
  const [nIn, nOut, nState, gateCount] = [0, 1, 2, 3].map((k) => Number(BigInt(toHex(info.subarray(32 * k, 32 * k + 32)))));
  const netlist = abiBytes(await call(t.processor, `${SEL_NETLIST}${word(t.id)}`, block));
  if (nState !== 0) throw new Error(`${t.name}: has state; eval capture needs a combinational circuit`);
  if (decode(netlist).some((e) => e.op === 'ref')) throw new Error(`${t.name}: uses REF; capture the targets too`);

  const nBytes = Math.ceil(nIn! / 8);
  const inputs = new Set<string>();
  if (nIn! <= 8) {
    for (let v = 0; v < 1 << nIn!; v++) inputs.add(toHex(Uint8Array.of(v)));
  } else {
    for (const f of t.fixed ?? []) inputs.add(f);
    const next = sampler(0xa10c41b + t.id);
    const mask = nIn! % 8 === 0 ? 0xff : (1 << (nIn! % 8)) - 1;
    while (inputs.size < (t.fixed?.length ?? 0) + t.samples) {
      const bytes = Uint8Array.from({ length: nBytes }, () => next());
      bytes[nBytes - 1]! &= mask;
      inputs.add(toHex(bytes));
    }
  }

  const cases = [];
  for (const input of inputs) {
    const outputs = abiBytes(await call(t.processor, evalCalldata(t.id, fromHex(input)), block));
    cases.push({ inputs: input, outputs: toHex(outputs) });
  }
  circuits.push({
    name: t.name,
    processor: t.processor,
    id: t.id,
    nIn,
    nOut,
    nState,
    gateCount,
    netlist: toHex(netlist),
    cases,
  });
  console.log(`${t.name}: ${gateCount} gates, ${cases.length} cases`);
}

const file = {
  format: 'ajochip-chain-vectors/1',
  note: 'netlist(id), circuitInfo(id) and eval(id, inputs) as returned by processor contracts on X Layer mainnet; read-only eth_call at one block',
  chainId: CHAIN_ID,
  block: Number(BigInt(block)),
  circuits,
};
const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vectors', 'xlayer-chain.json');
mkdirSync(dirname(out), { recursive: true });
const body = circuits
  .map((c) => {
    const { cases, ...head } = c;
    const lines = cases.map((x) => `        ${JSON.stringify(x)}`).join(',\n');
    return `    ${JSON.stringify(head).slice(0, -1)},"cases":[\n${lines}\n      ]}`;
  })
  .join(',\n');
const { circuits: _omit, ...header } = file;
writeFileSync(out, `${JSON.stringify(header, null, 2).replace(/\n\}$/, ',\n  "circuits": [\n')}${body}\n  ]\n}\n`);
console.log(`wrote ${out} at block ${file.block}`);
