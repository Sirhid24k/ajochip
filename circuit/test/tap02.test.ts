import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  type Circuit,
  type Element,
  type IllFormedCode,
  type RefResolver,
  IllFormedError,
  analyze,
  decode,
  encode,
  evalBytes,
  fromHex,
  load,
  packBits,
  refKey,
  stepBytes,
  toHex,
  unpackBits,
} from '../src/index';

// ── the official TAP-02 vectors (TapeOutProtocol/TAPs, assets/tap-02/vectors.json, CC0) ──

const OFFICIAL_PATH = fileURLToPath(new URL('../vectors/tap-02/vectors.json', import.meta.url));
const OFFICIAL_SHA256 = '1a02f5cf991c130a22dc6cc6ee93d0f8fe0720afed081665fa8b8018aefd203b'; // TAP-02, "Test Cases"

interface RefVector {
  cpu: string;
  id: number;
  nIn: number;
  nOut: number;
  netlist: string;
}
interface ValidVector {
  name: string;
  nIn: number;
  nOut: number;
  nState: number;
  netlist: string;
  refs: RefVector[];
  truthTable?: { inputs: string; outputs: string }[];
  beats?: { state: string; inputs: string; newState: string; outputs: string }[];
}
interface IllFormedVector {
  name: string;
  nIn: number;
  nOut: number;
  netlist: string;
  reason: string;
  refs: RefVector[];
}
interface OfficialVectors {
  format: string;
  valid: ValidVector[];
  illFormed: IllFormedVector[];
  packingEdgeCases: { circuit: string; cases: { case: string; inputs: string; outputs: string }[] };
}

const officialText = readFileSync(OFFICIAL_PATH, 'utf8');
const official = JSON.parse(officialText) as OfficialVectors;

/** A resolver over a vector's `refs` list (the placeholder processor of the official vectors). */
function resolverFor(refs: RefVector[]): RefResolver {
  const loaded = new Map<string, Circuit>();
  const resolve: RefResolver = (cpu, id) => {
    const key = refKey(cpu, id);
    const hit = loaded.get(key);
    if (hit) return hit;
    const ref = refs.find((r) => refKey(r.cpu, BigInt(r.id)) === key);
    if (!ref) return undefined;
    const circuit = load(fromHex(ref.netlist), ref.nIn, ref.nOut, resolve);
    loaded.set(key, circuit);
    return circuit;
  };
  return resolve;
}

const bare = (bytes: Uint8Array): string => toHex(bytes).slice(2);

describe('official TAP-02 vectors', () => {
  it('is the published file, byte for byte', () => {
    const lf = officialText.replace(/\r\n/g, '\n'); // a checkout may have converted line endings
    expect(createHash('sha256').update(lf).digest('hex')).toBe(OFFICIAL_SHA256);
    expect(official.format).toBe('tap-netlist-vectors/1');
    expect(official.valid.map((v) => v.name)).toEqual(['nand', 'constants', 'popcount8_3151', 'toggle', 'ref_with_state']);
    expect(official.illFormed).toHaveLength(8);
  });

  for (const v of official.valid) {
    describe(`valid: ${v.name}`, () => {
      const bytes = fromHex(v.netlist);
      const circuit = load(bytes, v.nIn, v.nOut, resolverFor(v.refs));

      it('decodes and re-encodes to the same bytes', () => {
        expect(toHex(encode(decode(bytes)))).toBe(v.netlist);
        expect(circuit.nState).toBe(v.nState);
      });

      if (v.truthTable) {
        it(`evaluates its truth table (${v.truthTable.length} rows)`, () => {
          for (const row of v.truthTable!) {
            expect(bare(evalBytes(circuit, fromHex(row.inputs))), `inputs ${row.inputs}`).toBe(row.outputs);
          }
        });
      }

      if (v.beats) {
        it(`steps through its beats (${v.beats.length} rows)`, () => {
          for (const row of v.beats!) {
            const result = stepBytes(circuit, fromHex(row.state), fromHex(row.inputs));
            expect(bare(result.newState), `state ${row.state} inputs ${row.inputs}`).toBe(row.newState);
            expect(bare(result.outputs), `state ${row.state} inputs ${row.inputs}`).toBe(row.outputs);
          }
        });
        it('refuses eval, as the contract does for a circuit with state', () => {
          expect(() => evalBytes(circuit, new Uint8Array())).toThrow('has latch: use step');
        });
      }
    });
  }

  it('popcount8_3151 is the population count of its 8 inputs on all 256 inputs', () => {
    const v = official.valid.find((x) => x.name === 'popcount8_3151')!;
    const circuit = load(fromHex(v.netlist), v.nIn, v.nOut);
    expect(v.truthTable).toHaveLength(256);
    expect(circuit.gateCount).toBe(55);
    for (let x = 0; x < 256; x++) {
      const ones = x.toString(2).replaceAll('0', '').length;
      expect(evalBytes(circuit, Uint8Array.of(x))[0]).toBe(ones);
    }
  });

  const EXPECTED_CODE: Record<string, IllFormedCode> = {
    unknown_opcode: 'bad-opcode',
    truncated_record: 'truncated-record',
    nand_forward_reference: 'future-signal',
    nOut_zero: 'pins-out-of-range',
    output_is_an_input: 'too-few-signals-for-outputs',
    more_outputs_than_elements: 'too-few-signals-for-outputs',
    ref_arity_mismatch: 'ref-pin-mismatch',
    ref_target_not_registered: 'ref-target-not-registered',
  };

  for (const v of official.illFormed) {
    it(`rejects ill-formed: ${v.name} (${v.reason})`, () => {
      expect(EXPECTED_CODE[v.name], 'a vector this test does not know').toBeDefined();
      let caught: unknown;
      try {
        load(fromHex(v.netlist), v.nIn, v.nOut, resolverFor(v.refs));
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(IllFormedError);
      expect((caught as IllFormedError).code).toBe(EXPECTED_CODE[v.name]);
    });
  }

  it('reads inputs leniently (packing edge cases)', () => {
    const v = official.valid.find((x) => x.name === official.packingEdgeCases.circuit)!;
    const circuit = load(fromHex(v.netlist), v.nIn, v.nOut);
    expect(official.packingEdgeCases.cases).toHaveLength(5);
    for (const c of official.packingEdgeCases.cases) {
      expect(bare(evalBytes(circuit, fromHex(c.inputs))), c.case).toBe(c.outputs);
    }
  });
});

// ── encoder and decoder ──

/** Deterministic pseudo-random integers (xorshift32). */
function rng(seed: number): (n: number) => number {
  let x = seed >>> 0 || 1;
  return (n) => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x % n;
  };
}

function randomElements(seed: number, count: number): Element[] {
  const next = rng(seed);
  const out: Element[] = [];
  for (let i = 0; i < count; i++) {
    const kind = next(10);
    if (kind < 6) {
      out.push({ op: 'nand', a: next(1 << 24), b: next(1 << 24) });
    } else if (kind < 8) {
      out.push({ op: 'latch', d: next(1 << 24) });
    } else {
      let cpu = '0x';
      for (let k = 0; k < 40; k++) cpu += next(16).toString(16);
      const id = (BigInt(next(2 ** 31)) << 33n) | BigInt(next(2 ** 31));
      const ins = Array.from({ length: next(6) }, () => next(1 << 24));
      out.push({ op: 'ref', cpu, id, ins, nOuts: 1 + next(255) });
    }
  }
  return out;
}

describe('encode / decode', () => {
  it('round-trips: decode(encode(n)) equals n', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const elements = randomElements(seed, 1 + (seed % 40));
      const bytes = encode(elements);
      expect(decode(bytes)).toEqual(elements);
      expect(toHex(encode(decode(bytes)))).toBe(toHex(bytes));
    }
  });

  it('uses the documented record layouts', () => {
    expect(toHex(encode([{ op: 'nand', a: 2, b: 3 }]))).toBe('0x00000002000003');
    expect(toHex(encode([{ op: 'nand', a: 0x010203, b: 0xfffefd }]))).toBe('0x00010203fffefd');
    expect(toHex(encode([{ op: 'latch', d: 7 }]))).toBe('0x01000007');
    const ref: Element = { op: 'ref', cpu: `0x${'00'.repeat(19)}aa`, id: 1n, ins: [2], nOuts: 1 };
    expect(toHex(encode([ref]))).toBe(`0x02${'00'.repeat(19)}aa${'00'.repeat(7)}010101000002`);
    expect(encode([ref]).length).toBe(31 + 3 * 1);
    expect(encode([])).toHaveLength(0);
    expect(decode(new Uint8Array())).toEqual([]);
  });

  it('refuses fields that do not fit', () => {
    expect(() => encode([{ op: 'nand', a: 1 << 24, b: 0 }])).toThrow(RangeError);
    expect(() => encode([{ op: 'nand', a: -1, b: 0 }])).toThrow(RangeError);
    expect(() => encode([{ op: 'latch', d: 1.5 }])).toThrow(RangeError);
    expect(() => encode([{ op: 'ref', cpu: '0x00', id: 1n, ins: [], nOuts: 1 }])).toThrow(RangeError);
    expect(() => encode([{ op: 'ref', cpu: `0x${'00'.repeat(20)}`, id: 1n << 64n, ins: [], nOuts: 1 }])).toThrow(RangeError);
  });

  it('rejects truncated records at every cut and unknown opcodes', () => {
    const bytes = encode(randomElements(7, 12));
    const boundaries = new Set<number>([0]);
    let p = 0;
    for (const e of decode(bytes)) {
      p += e.op === 'nand' ? 7 : e.op === 'latch' ? 4 : 31 + 3 * e.ins.length;
      boundaries.add(p);
    }
    for (let cut = 0; cut < bytes.length; cut++) {
      if (boundaries.has(cut)) {
        expect(() => decode(bytes.subarray(0, cut))).not.toThrow();
      } else {
        expect(() => decode(bytes.subarray(0, cut)), `cut at ${cut}`).toThrow(IllFormedError);
      }
    }
    for (const op of [0x03, 0x10, 0xff]) {
      expect(() => decode(Uint8Array.of(op, 0, 0, 2, 0, 0, 3))).toThrow(/unknown opcode/);
    }
  });

  it('parses and prints hex', () => {
    expect(fromHex('0x00ff')).toEqual(Uint8Array.of(0, 255));
    expect(fromHex('00FF')).toEqual(Uint8Array.of(0, 255));
    expect(fromHex('0x')).toHaveLength(0);
    expect(toHex(Uint8Array.of(0, 255))).toBe('0x00ff');
    expect(() => fromHex('0x0')).toThrow(SyntaxError);
    expect(() => fromHex('zz')).toThrow(SyntaxError);
  });
});

describe('well-formedness', () => {
  const nand = (a: number, b: number): Element => ({ op: 'nand', a, b });
  const codeOf = (fn: () => unknown): string => {
    try {
      fn();
    } catch (err) {
      return err instanceof IllFormedError ? err.code : `other: ${String(err)}`;
    }
    return 'accepted';
  };

  it('accepts a NAND that reads constants, inputs and earlier gates', () => {
    const c = analyze({ nIn: 2, nOut: 1, elements: [nand(0, 1), nand(2, 3), nand(4, 5)] });
    expect(c.nSignals).toBe(7);
    expect(c.gateCount).toBe(3);
    expect(c.ownNands).toBe(3);
    expect(c.nState).toBe(0);
    expect(c.firstOut).toEqual([4, 5, 6]);
  });

  it('rejects a NAND that reads itself or a later signal', () => {
    expect(codeOf(() => analyze({ nIn: 2, nOut: 1, elements: [nand(4, 2)] }))).toBe('future-signal');
    expect(codeOf(() => analyze({ nIn: 2, nOut: 1, elements: [nand(2, 5), nand(2, 3)] }))).toBe('future-signal');
  });

  it('lets a LATCH read forward but not past the last signal', () => {
    expect(analyze({ nIn: 1, nOut: 1, elements: [{ op: 'latch', d: 4 }, nand(2, 3)] }).nState).toBe(1);
    expect(codeOf(() => analyze({ nIn: 1, nOut: 1, elements: [{ op: 'latch', d: 5 }, nand(2, 3)] }))).toBe(
      'latch-out-of-range',
    );
  });

  it('enforces the pin limits', () => {
    expect(codeOf(() => analyze({ nIn: 65_537, nOut: 1, elements: [nand(0, 1)] }))).toBe('pins-out-of-range');
    expect(codeOf(() => analyze({ nIn: 0, nOut: 0, elements: [nand(0, 1)] }))).toBe('pins-out-of-range');
    expect(codeOf(() => analyze({ nIn: 0, nOut: 1, elements: [nand(0, 1)] }))).toBe('accepted');
    expect(codeOf(() => analyze({ nIn: 0, nOut: 2, elements: [nand(0, 1)] }))).toBe('too-few-signals-for-outputs');
  });

  it('needs a resolver for REF', () => {
    const ref: Element = { op: 'ref', cpu: `0x${'00'.repeat(19)}aa`, id: 1n, ins: [2], nOuts: 1 };
    expect(codeOf(() => analyze({ nIn: 1, nOut: 1, elements: [ref] }))).toBe('ref-without-resolver');
  });
});

describe('bit packing', () => {
  it('packs LSB first into ceil(n / 8) bytes', () => {
    expect(packBits([1])).toEqual(Uint8Array.of(0x01));
    expect(packBits([0, 1])).toEqual(Uint8Array.of(0x02));
    expect(packBits([1, 0, 0, 0, 0, 0, 0, 1])).toEqual(Uint8Array.of(0x81));
    expect(packBits([0, 0, 0, 0, 0, 0, 0, 0, 1])).toEqual(Uint8Array.of(0x00, 0x01));
    expect(packBits([])).toHaveLength(0);
  });

  it('unpacks leniently: missing bytes are 0, extra bits and bytes are ignored', () => {
    expect(unpackBits(Uint8Array.of(0x05), 3)).toEqual([1, 0, 1]);
    expect(unpackBits(new Uint8Array(), 3)).toEqual([0, 0, 0]);
    expect(unpackBits(Uint8Array.of(0xff, 0xff), 2)).toEqual([1, 1]);
    expect(unpackBits(Uint8Array.of(0x01), 10)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('round-trips', () => {
    const next = rng(99);
    for (let n = 0; n < 40; n++) {
      const bits = Array.from({ length: n }, () => next(2));
      expect(unpackBits(packBits(bits), n)).toEqual(bits);
    }
  });
});
