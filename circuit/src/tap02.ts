/**
 * TAP-02 netlist format: encoder, decoder, well-formedness check and bit packing.
 *
 * Format facts and their verification: docs/TAPEOUT_INTERFACE.md §3 (source: TapeOutProtocol/TAPs,
 * TAPs/TAP-02.md §2–§5). A netlist is a concatenation of records with no header, no padding and no
 * terminator; multi-byte integers are big-endian; `nIn` and `nOut` travel beside the bytes.
 *
 *   0x00 NAND   a:u24 b:u24                                              7 bytes, 1 signal
 *   0x01 LATCH  d:u24                                                    4 bytes, 1 signal
 *   0x02 REF    cpu:20 bytes, id:u64, nIns:u8, nOuts:u8, ins:u24 × nIns  31 + 3·nIns bytes, nOuts signals
 *
 * Signals: 0 = constant 0, 1 = constant 1, 2 … 1 + nIn = inputs, then one per element output in
 * record order. The circuit's outputs are the last `nOut` signals.
 *
 * AjoChip's payout circuit uses NAND only. LATCH and REF are implemented so the official vectors pass.
 */

export const OPCODE_NAND = 0x00;
export const OPCODE_LATCH = 0x01;
export const OPCODE_REF = 0x02;

export const MAX_SIGNALS = 1 << 24;
export const MAX_PINS = 1 << 16;
export const MAX_GATES = 2 ** 32 - 1;
const MAX_U24 = MAX_SIGNALS - 1;

export interface NandElement {
  op: 'nand';
  a: number;
  b: number;
}

export interface LatchElement {
  op: 'latch';
  /** May refer forward: this is how feedback is built. */
  d: number;
}

export interface RefElement {
  op: 'ref';
  /** Processor address: `0x` and 40 lowercase hex digits. */
  cpu: string;
  id: bigint;
  ins: number[];
  nOuts: number;
}

export type Element = NandElement | LatchElement | RefElement;

/** Records plus the two numbers that are stored beside them. Not yet checked. */
export interface Netlist {
  nIn: number;
  nOut: number;
  elements: Element[];
}

/** A well-formed netlist with everything the simulator needs. Produced by `analyze`. */
export interface Circuit extends Netlist {
  /** Total number of signals: 2 + nIn + signals produced by all elements. */
  nSignals: number;
  /** State bits: one per LATCH plus the state of every REF'd circuit, in record order. */
  nState: number;
  /** NAND + LATCH, including those reached through REF (as `circuitInfo().gateCount`). */
  gateCount: number;
  /** NAND and LATCH records of this netlist alone: what tape-out burns. */
  ownNands: number;
  ownLatches: number;
  /** Index of the first signal each element produces. */
  firstOut: number[];
  /** Index of each element's first state bit. */
  stateBase: number[];
  /** REF'd circuits, by `refKey`. */
  subs: Map<string, Circuit>;
  /** 0 without REF; otherwise 1 + the deepest REF'd circuit. */
  refDepth: number;
}

export type IllFormedCode =
  | 'bad-opcode'
  | 'truncated-record'
  | 'too-many-signals'
  | 'pins-out-of-range'
  | 'too-few-signals-for-outputs'
  | 'future-signal'
  | 'latch-out-of-range'
  | 'ref-without-resolver'
  | 'ref-target-not-registered'
  | 'ref-pin-mismatch'
  | 'ref-size'
  | 'size-overflow';

/** A netlist that TAP-02 §3 rejects. */
export class IllFormedError extends Error {
  readonly code: IllFormedCode;
  constructor(code: IllFormedCode, message: string) {
    super(message);
    this.name = 'IllFormedError';
    this.code = code;
  }
}

/** Looks up a REF target. Returns `undefined` when (cpu, id) is not a circuit of a registered processor. */
export type RefResolver = (cpu: string, id: bigint) => Circuit | undefined;

export const refKey = (cpu: string, id: bigint): string => `${cpu.toLowerCase()}#${id}`;

// ── hex ──────────────────────────────────────────────────────────────────────

/** Parses hex with or without `0x`. Throws on odd length or non-hex characters. */
export function fromHex(hex: string): Uint8Array {
  const body = hex.startsWith('0x') || hex.startsWith('0X') ? hex.slice(2) : hex;
  if (body.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(body)) throw new SyntaxError(`not a hex byte string: ${hex}`);
  const out = new Uint8Array(body.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(body.slice(2 * i, 2 * i + 2), 16);
  return out;
}

/** `0x`-prefixed lowercase hex. */
export function toHex(bytes: Uint8Array): string {
  let out = '0x';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

// ── encode / decode (§2) ─────────────────────────────────────────────────────

function checkU24(value: number, what: string): void {
  if (!Number.isInteger(value) || value < 0 || value > MAX_U24) {
    throw new RangeError(`${what} must be an integer from 0 to ${MAX_U24}, got ${value}`);
  }
}

/** Encodes records to TAP-02 bytes. Throws RangeError for a field that does not fit its width. */
export function encode(elements: readonly Element[]): Uint8Array {
  const out: number[] = [];
  const u24 = (value: number, what: string): void => {
    checkU24(value, what);
    out.push((value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
  };
  elements.forEach((e, i) => {
    if (e.op === 'nand') {
      out.push(OPCODE_NAND);
      u24(e.a, `element ${i}: NAND a`);
      u24(e.b, `element ${i}: NAND b`);
    } else if (e.op === 'latch') {
      out.push(OPCODE_LATCH);
      u24(e.d, `element ${i}: LATCH d`);
    } else {
      const cpu = fromHex(e.cpu);
      if (cpu.length !== 20) throw new RangeError(`element ${i}: REF cpu must be 20 bytes`);
      if (e.id < 0n || e.id >= 1n << 64n) throw new RangeError(`element ${i}: REF id must fit in 64 bits`);
      if (e.ins.length > 255) throw new RangeError(`element ${i}: REF has more than 255 inputs`);
      if (!Number.isInteger(e.nOuts) || e.nOuts < 0 || e.nOuts > 255) {
        throw new RangeError(`element ${i}: REF nOuts must be an integer from 0 to 255`);
      }
      out.push(OPCODE_REF, ...cpu);
      for (let shift = 56n; shift >= 0n; shift -= 8n) out.push(Number((e.id >> shift) & 0xffn));
      out.push(e.ins.length, e.nOuts);
      e.ins.forEach((s, k) => u24(s, `element ${i}: REF input ${k}`));
    }
  });
  return Uint8Array.from(out);
}

/**
 * Decodes TAP-02 bytes into records. Checks only the record structure (opcodes and lengths);
 * use `analyze` or `load` for the full well-formedness check.
 */
export function decode(bytes: Uint8Array): Element[] {
  const elements: Element[] = [];
  let p = 0;
  // Lengths are checked before reading, and nothing is allocated from a count field first (§7.2).
  const need = (k: number): void => {
    if (p + k > bytes.length) throw new IllFormedError('truncated-record', `truncated record at byte ${p}`);
  };
  const u8 = (): number => {
    need(1);
    return bytes[p++]!;
  };
  const u24 = (): number => {
    need(3);
    const value = (bytes[p]! << 16) | (bytes[p + 1]! << 8) | bytes[p + 2]!;
    p += 3;
    return value;
  };
  while (p < bytes.length) {
    const at = p;
    const op = u8();
    if (op === OPCODE_NAND) {
      const a = u24();
      const b = u24();
      elements.push({ op: 'nand', a, b });
    } else if (op === OPCODE_LATCH) {
      elements.push({ op: 'latch', d: u24() });
    } else if (op === OPCODE_REF) {
      need(20);
      const cpu = toHex(bytes.subarray(p, p + 20));
      p += 20;
      need(8);
      let id = 0n;
      for (let k = 0; k < 8; k++) id = (id << 8n) | BigInt(bytes[p + k]!);
      p += 8;
      const nIns = u8();
      const nOuts = u8();
      need(3 * nIns);
      const ins: number[] = [];
      for (let k = 0; k < nIns; k++) ins.push(u24());
      elements.push({ op: 'ref', cpu, id, ins, nOuts });
    } else {
      throw new IllFormedError('bad-opcode', `unknown opcode 0x${op.toString(16).padStart(2, '0')} at byte ${at}`);
    }
  }
  return elements;
}

// ── well-formedness (§3) ─────────────────────────────────────────────────────

const producedBy = (e: Element): number => (e.op === 'ref' ? e.nOuts : 1);

/**
 * Checks TAP-02 §3 and returns the analyzed circuit. Throws `IllFormedError` on the first failure.
 * `resolve` is needed only for netlists that contain REF.
 */
export function analyze(netlist: Netlist, resolve?: RefResolver): Circuit {
  const { nIn, nOut, elements } = netlist;
  let produced = 0;
  for (const e of elements) produced += producedBy(e);
  const nSignals = 2 + nIn + produced;

  if (nSignals > MAX_SIGNALS) throw new IllFormedError('too-many-signals', 'more than 2^24 signals');
  if (!Number.isInteger(nIn) || !Number.isInteger(nOut) || nIn < 0 || nIn > MAX_PINS || nOut < 1 || nOut > MAX_PINS) {
    throw new IllFormedError('pins-out-of-range', `nIn/nOut out of range (nIn ${nIn}, nOut ${nOut})`);
  }
  // Outputs are always signals produced by elements, never inputs or constants.
  if (produced < nOut) throw new IllFormedError('too-few-signals-for-outputs', 'too few signals for outputs');

  const firstOut: number[] = [];
  const stateBase: number[] = [];
  const subs = new Map<string, Circuit>();
  let next = 2 + nIn;
  let nState = 0;
  let gateCount = 0;
  let ownNands = 0;
  let ownLatches = 0;
  let refDepth = 0;

  elements.forEach((e, i) => {
    firstOut.push(next);
    stateBase.push(nState);
    if (e.op === 'nand') {
      // References go backwards only.
      for (const s of [e.a, e.b]) {
        if (s >= next) throw new IllFormedError('future-signal', `NAND: signal ${s} is not available to element ${i}`);
      }
      ownNands += 1;
      gateCount += 1;
    } else if (e.op === 'latch') {
      if (e.d >= nSignals) throw new IllFormedError('latch-out-of-range', `LATCH d ${e.d} out of range`);
      ownLatches += 1;
      gateCount += 1;
      nState += 1;
    } else {
      for (const s of e.ins) {
        if (s >= next) throw new IllFormedError('future-signal', `REF: signal ${s} is not available to element ${i}`);
      }
      if (!resolve) throw new IllFormedError('ref-without-resolver', 'REF without a resolver');
      const sub = resolve(e.cpu, e.id);
      if (!sub) {
        throw new IllFormedError('ref-target-not-registered', 'REF target is not a circuit of a registered processor');
      }
      if (sub.nIn !== e.ins.length || sub.nOut !== e.nOuts) {
        throw new IllFormedError('ref-pin-mismatch', 'REF arity does not match the target circuit');
      }
      if (sub.nState > MAX_SIGNALS) throw new IllFormedError('ref-size', 'REF size');
      subs.set(refKey(e.cpu, e.id), sub);
      nState += sub.nState;
      gateCount += sub.gateCount;
      refDepth = Math.max(refDepth, 1 + sub.refDepth);
    }
    next += producedBy(e);
  });

  if (nState > MAX_SIGNALS || gateCount > MAX_GATES) throw new IllFormedError('size-overflow', 'size overflow');

  return {
    nIn,
    nOut,
    elements: [...elements],
    nSignals,
    nState,
    gateCount,
    ownNands,
    ownLatches,
    firstOut,
    stateBase,
    subs,
    refDepth,
  };
}

/** Decodes and checks: the equivalent of what `tapeout(netlist, nIn, nOut)` accepts. */
export function load(bytes: Uint8Array, nIn: number, nOut: number, resolve?: RefResolver): Circuit {
  return analyze({ nIn, nOut, elements: decode(bytes) }, resolve);
}

// ── bit packing (§5) ─────────────────────────────────────────────────────────

/** Bit `i` goes to bit `i mod 8` of byte `floor(i / 8)`; exactly `ceil(n / 8)` bytes, padding bits zero. */
export function packBits(bits: readonly number[]): Uint8Array {
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((v, i) => {
    if (v) out[i >> 3]! |= 1 << (i & 7);
  });
  return out;
}

/**
 * Reads `n` bits the way the contracts read inputs and state: a bit beyond the end of the byte
 * string reads as 0; extra bytes and padding bits are ignored. Never rejects a length.
 */
export function unpackBits(bytes: Uint8Array, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(i >> 3 < bytes.length ? (bytes[i >> 3]! >> (i & 7)) & 1 : 0);
  return out;
}
