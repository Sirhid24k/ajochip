import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  type PayoutVectorFile,
  N_IN,
  N_OUT,
  analyze,
  beat,
  buildPayoutArtifact,
  decide,
  evalBytes,
  fromHex,
  hexByte,
  load,
  outputByte,
  stepBytes,
  toHex,
} from '../src/index';

const read = (relative: string): string => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');

describe('payout netlist in simulation', () => {
  const payout = JSON.parse(read('../vectors/payout.json')) as PayoutVectorFile;
  // What is simulated is the committed hex file, decoded: the exact bytes that get taped out.
  const committed = fromHex(read('../out/payout.netlist.hex').trim());
  const circuit = load(committed, N_IN, N_OUT);

  it('equals circuit/vectors/payout.json on all 256 inputs', () => {
    expect(payout.cases).toHaveLength(256);
    for (const c of payout.cases) {
      const out = evalBytes(circuit, fromHex(c.inputs));
      expect(toHex(out), `inputs ${c.inputs}`).toBe(c.output);
    }
  });

  it('equals the reference rule on all 256 inputs, one output byte each', () => {
    let pay = 0;
    let use = 0;
    for (let bits = 0; bits < 256; bits++) {
      const out = evalBytes(circuit, Uint8Array.of(bits));
      expect(out).toHaveLength(1);
      expect(out[0], hexByte(bits)).toBe(outputByte(decide(bits)));
      if (out[0] === 0x01) pay++;
      if (out[0] === 0x02) use++;
    }
    expect([pay, use]).toEqual([4, 1]);
  });

  it('PAY is the second-to-last signal and USE_COLLATERAL the last', () => {
    for (const bits of [0xff, 0xf7, 0x00]) {
      const inputs = Array.from({ length: 8 }, (_, i) => (bits >> i) & 1);
      const { outputs } = beat(circuit, [], inputs);
      const want = decide(bits);
      expect(outputs).toEqual([want.pay ? 1 : 0, want.useCollateral ? 1 : 0]);
    }
  });

  it('reads the input the way the contract does: extra bytes are ignored, an empty input is all zero', () => {
    expect(evalBytes(circuit, Uint8Array.of(0xff, 0xaa))).toEqual(Uint8Array.of(0x01));
    expect(evalBytes(circuit, new Uint8Array())).toEqual(Uint8Array.of(0x00));
  });

  it('the freshly built netlist behaves the same as the committed bytes', () => {
    const fresh = buildPayoutArtifact();
    for (let bits = 0; bits < 256; bits++) {
      expect(evalBytes(fresh.circuit, Uint8Array.of(bits))).toEqual(evalBytes(circuit, Uint8Array.of(bits)));
    }
  });
});

interface ChainVectors {
  format: string;
  chainId: number;
  block: number;
  circuits: {
    name: string;
    nIn: number;
    nOut: number;
    nState: number;
    gateCount: number;
    netlist: string;
    cases: { inputs: string; outputs: string }[];
  }[];
}

// Results returned by the processor contracts on X Layer mainnet, captured read-only with
// scripts/capture-chain-vectors.ts. The simulator must reproduce every one of them.
describe('simulator against X Layer mainnet eval results', () => {
  const chain = JSON.parse(read('../vectors/xlayer-chain.json')) as ChainVectors;

  it('has the captured circuits', () => {
    expect(chain.format).toBe('ajochip-chain-vectors/1');
    expect(chain.chainId).toBe(196);
    expect(chain.circuits.length).toBeGreaterThanOrEqual(5);
    expect(chain.circuits.reduce((n, c) => n + c.cases.length, 0)).toBeGreaterThanOrEqual(150);
    expect(chain.circuits.some((c) => c.nOut > 8), 'a circuit with more than one output byte').toBe(true);
  });

  for (const c of chain.circuits) {
    it(`${c.name}: circuitInfo and ${c.cases.length} eval results match`, () => {
      const circuit = load(fromHex(c.netlist), c.nIn, c.nOut);
      expect(circuit.nState).toBe(c.nState);
      expect(circuit.gateCount).toBe(c.gateCount);
      for (const k of c.cases) {
        expect(toHex(evalBytes(circuit, fromHex(k.inputs))), `inputs ${k.inputs}`).toBe(k.outputs);
      }
    });
  }
});

describe('evaluator', () => {
  it('computes NAND, constants and output order', () => {
    // s3 = NAND(in0, const1) = NOT in0; s4 = NAND(in0, const0) = 1
    const c = analyze({ nIn: 1, nOut: 2, elements: [{ op: 'nand', a: 2, b: 1 }, { op: 'nand', a: 2, b: 0 }] });
    expect(evalBytes(c, Uint8Array.of(0))).toEqual(Uint8Array.of(0b11));
    expect(evalBytes(c, Uint8Array.of(1))).toEqual(Uint8Array.of(0b10));
  });

  it('a LATCH outputs the previous beat and stores this beat', () => {
    // q = LATCH(d = in0); output = NAND(q, q) = NOT q
    const c = analyze({ nIn: 1, nOut: 1, elements: [{ op: 'latch', d: 2 }, { op: 'nand', a: 3, b: 3 }] });
    expect(stepBytes(c, Uint8Array.of(0), Uint8Array.of(1))).toEqual({
      newState: Uint8Array.of(1),
      outputs: Uint8Array.of(1),
    });
    expect(stepBytes(c, Uint8Array.of(1), Uint8Array.of(0))).toEqual({
      newState: Uint8Array.of(0),
      outputs: Uint8Array.of(0),
    });
  });

  it('checks bit-array lengths and applies the gate limit', () => {
    const c = analyze({ nIn: 2, nOut: 1, elements: [{ op: 'nand', a: 2, b: 3 }] });
    expect(() => beat(c, [], [1])).toThrow(RangeError);
    expect(() => beat(c, [1], [1, 1])).toThrow(RangeError);
    expect(() => evalBytes(c, Uint8Array.of(3), { maxGates: 0 })).toThrow(/limit/);
  });
});
