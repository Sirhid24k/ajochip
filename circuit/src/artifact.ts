/**
 * The payout netlist as committed build output: the TAP-02 bytes and their metadata.
 * `pnpm circuit:build` writes these to circuit/out/. Nothing here depends on time, machine or
 * randomness, so the same source always gives the same bytes and hashes.
 */
import { createHash } from 'node:crypto';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { buildPayoutNetlist } from './netlist/payout.ts';
import { INPUT_BITS, OUTPUT_BITS } from './rule.ts';
import { type Circuit, analyze, encode, toHex } from './tap02.ts';

export const NETLIST_FILE = 'payout.netlist.hex';
export const META_FILE = 'payout.meta.json';

export interface PayoutMeta {
  name: 'ajochip-payout';
  spec: string;
  format: string;
  /** Arguments of `tapeout(netlist, nIn, nOut)`. */
  nIn: number;
  nOut: number;
  /** What `circuitInfo(id)` must return after tape-out. */
  nState: number;
  gateCount: number;
  /** Transistors burned at tape-out: one per NAND record (token id 0) and per LATCH record (token id 1). */
  nandCount: number;
  latchCount: number;
  signals: number;
  bytes: number;
  inputs: readonly string[];
  outputs: readonly string[];
  /** keccak256 of the netlist bytes: the hash the circle contract records. */
  keccak256: string;
  sha256: string;
  netlistFile: string;
}

export interface PayoutArtifact {
  circuit: Circuit;
  bytes: Uint8Array;
  /** Content of `payout.netlist.hex`: `0x`-prefixed lowercase hex and a newline. */
  netlistText: string;
  meta: PayoutMeta;
  /** Content of `payout.meta.json`. */
  metaText: string;
}

export function buildPayoutArtifact(): PayoutArtifact {
  const circuit = analyze(buildPayoutNetlist());
  const bytes = encode(circuit.elements);
  const meta: PayoutMeta = {
    name: 'ajochip-payout',
    spec: 'docs/CIRCUIT_SPEC.md',
    format: 'TAP-02 netlist (docs/TAPEOUT_INTERFACE.md §3)',
    nIn: circuit.nIn,
    nOut: circuit.nOut,
    nState: circuit.nState,
    gateCount: circuit.gateCount,
    nandCount: circuit.ownNands,
    latchCount: circuit.ownLatches,
    signals: circuit.nSignals,
    bytes: bytes.length,
    inputs: INPUT_BITS,
    outputs: OUTPUT_BITS,
    keccak256: toHex(keccak_256(bytes)),
    sha256: `0x${createHash('sha256').update(bytes).digest('hex')}`,
    netlistFile: NETLIST_FILE,
  };
  return {
    circuit,
    bytes,
    netlistText: `${toHex(bytes)}\n`,
    meta,
    metaText: `${JSON.stringify(meta, null, 2)}\n`,
  };
}
