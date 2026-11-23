import { describe, expect, it } from 'vitest';
import { type Netlist, type Signal, NetlistBuilder, analyze, beat, buildPayoutNetlist, decide, encode, toHex } from '../src/index';

/** All outputs of a netlist for every input combination, as bit arrays. */
function truthTable(netlist: Netlist): number[][] {
  const circuit = analyze(netlist);
  const rows: number[][] = [];
  for (let v = 0; v < 1 << netlist.nIn; v++) {
    const inputs = Array.from({ length: netlist.nIn }, (_, i) => (v >> i) & 1);
    rows.push(beat(circuit, [], inputs).outputs);
  }
  return rows;
}

/** Builds a one-output circuit from `make` and returns its output for each input value. */
function table1(nIn: number, make: (b: NetlistBuilder, ins: Signal[]) => Signal): number[] {
  const b = new NetlistBuilder(nIn);
  return truthTable(b.build([make(b, b.inputs())])).map((row) => row[0]!);
}

const gates = (nIn: number, make: (b: NetlistBuilder, ins: Signal[]) => Signal): number => {
  const b = new NetlistBuilder(nIn);
  return b.build([make(b, b.inputs())]).elements.length;
};

describe('builder helpers, built only from NAND', () => {
  it('NAND', () => {
    expect(table1(2, (b, [x, y]) => b.nand(x!, y!))).toEqual([1, 1, 1, 0]);
  });
  it('NOT is 1 gate', () => {
    expect(table1(1, (b, [x]) => b.not(x!))).toEqual([1, 0]);
    expect(gates(1, (b, [x]) => b.not(x!))).toBe(1);
  });
  it('AND is 2 gates', () => {
    expect(table1(2, (b, [x, y]) => b.and(x!, y!))).toEqual([0, 0, 0, 1]);
    expect(gates(2, (b, [x, y]) => b.and(x!, y!))).toBe(2);
  });
  it('OR is 3 gates', () => {
    expect(table1(2, (b, [x, y]) => b.or(x!, y!))).toEqual([0, 1, 1, 1]);
    expect(gates(2, (b, [x, y]) => b.or(x!, y!))).toBe(3);
  });
  it('multi-input AND is 2 gates per extra input', () => {
    for (let n = 1; n <= 6; n++) {
      const table = table1(n, (b, ins) => b.andAll(ins));
      table.forEach((out, v) => expect(out, `n=${n} v=${v}`).toBe(v === (1 << n) - 1 ? 1 : 0));
      // A lone input has to be copied to become an output: 2 gates.
      expect(gates(n, (b, ins) => b.andAll(ins))).toBe(n === 1 ? 2 : 2 * (n - 1));
    }
  });
  it('multi-input OR', () => {
    for (let n = 1; n <= 5; n++) {
      const table = table1(n, (b, ins) => b.orAll(ins));
      table.forEach((out, v) => expect(out, `n=${n} v=${v}`).toBe(v === 0 ? 0 : 1));
    }
  });
  it('constants', () => {
    expect(table1(1, (b, [x]) => b.and(x!, b.one))).toEqual([0, 1]);
    expect(table1(1, (b, [x]) => b.and(x!, b.zero))).toEqual([0, 0]);
    expect(table1(1, (b) => b.one)).toEqual([1, 1]);
  });
});

describe('builder layout', () => {
  it('creates an identical gate once, in either operand order', () => {
    const b = new NetlistBuilder(2);
    const [x, y] = b.inputs();
    expect(b.nand(x!, y!)).toBe(b.nand(y!, x!));
    expect(b.and(x!, y!)).toBe(b.and(y!, x!));
    expect(b.gateCount).toBe(2);
  });

  it('puts the outputs last, in the order given', () => {
    const b = new NetlistBuilder(2);
    const [x, y] = b.inputs();
    const first = b.and(x!, y!); // created first
    const second = b.or(x!, y!);
    for (const order of [
      [first, second],
      [second, first],
    ]) {
      const rows = truthTable(b.build(order));
      const and = [0, 0, 0, 1];
      const or = [0, 1, 1, 1];
      rows.forEach((row, v) => {
        expect(row).toEqual(order[0] === first ? [and[v], or[v]] : [or[v], and[v]]);
      });
    }
  });

  it('copies an output that another gate reads, or that is listed twice', () => {
    const b = new NetlistBuilder(2);
    const [x, y] = b.inputs();
    const inner = b.nand(x!, y!);
    const outer = b.not(inner); // reads `inner`
    const netlist = b.build([inner, outer, inner]);
    expect(truthTable(netlist)).toEqual([
      [1, 0, 1],
      [1, 0, 1],
      [1, 0, 1],
      [0, 1, 0],
    ]);
    expect(netlist.elements).toHaveLength(4); // inner, two copies of it, outer
  });

  it('can output an input or a constant', () => {
    const b = new NetlistBuilder(1);
    const [x] = b.inputs();
    expect(truthTable(b.build([x!, b.zero, b.one]))).toEqual([
      [0, 0, 1],
      [1, 0, 1],
    ]);
  });

  it('drops gates no output depends on', () => {
    const b = new NetlistBuilder(2);
    const [x, y] = b.inputs();
    b.or(x!, y!); // unused
    expect(b.build([b.nand(x!, y!)]).elements).toHaveLength(1);
  });

  it('always produces a well-formed netlist and leaves the builder reusable', () => {
    const b = new NetlistBuilder(3);
    const [x, y, z] = b.inputs();
    const out = b.orAll([b.and(x!, y!), b.and(y!, z!), b.and(x!, z!)]); // majority
    const once = b.build([out]);
    const twice = b.build([out]);
    expect(toHex(encode(twice.elements))).toBe(toHex(encode(once.elements)));
    expect(() => analyze(once)).not.toThrow();
    expect(truthTable(once).map((r) => r[0])).toEqual([0, 0, 0, 1, 0, 1, 1, 1]);
  });

  it('rejects bad arguments', () => {
    const b = new NetlistBuilder(2);
    expect(() => b.input(2)).toThrow(RangeError);
    expect(() => b.nand(2, 99)).toThrow(RangeError);
    expect(() => b.andAll([])).toThrow(RangeError);
    expect(() => b.build([])).toThrow(RangeError);
    expect(() => new NetlistBuilder(-1)).toThrow(RangeError);
  });
});

describe('payout netlist', () => {
  const netlist = buildPayoutNetlist();

  it('has 8 inputs, 2 outputs and 16 NAND gates, and nothing else', () => {
    expect(netlist.nIn).toBe(8);
    expect(netlist.nOut).toBe(2);
    expect(netlist.elements).toHaveLength(16);
    expect(netlist.elements.every((e) => e.op === 'nand')).toBe(true);
    const circuit = analyze(netlist);
    expect(circuit.nState).toBe(0);
    expect(circuit.nSignals).toBe(26);
  });

  it('computes PAY and USE_COLLATERAL on all 256 inputs', () => {
    truthTable(netlist).forEach((row, bits) => {
      const want = decide(bits);
      expect(row, `bits ${bits}`).toEqual([want.pay ? 1 : 0, want.useCollateral ? 1 : 0]);
    });
  });

  it('shares the common term: both outputs depend on one gate for b0·b1·b2·b6·b7', () => {
    // Building the two outputs separately costs 10 + 15 gates; sharing brings it to 16.
    const pay = new NetlistBuilder(8);
    const p = pay.inputs();
    const payAlone = pay.build([pay.andAll([p[0]!, p[1]!, p[2]!, p[6]!, p[7]!, p[3]!])]).elements.length;
    expect(payAlone).toBe(10);
    expect(netlist.elements.length).toBeLessThan(payAlone + 15);
  });

  it('is deterministic', () => {
    expect(toHex(encode(buildPayoutNetlist().elements))).toBe(toHex(encode(netlist.elements)));
  });
});
