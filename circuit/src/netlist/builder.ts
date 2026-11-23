/**
 * A small NAND-only netlist builder.
 *
 * Signals are handed out as opaque handles while building. `build(outputs)` then lays the gates out
 * in TAP-02 order: references go backwards only, and the circuit's outputs are the last `nOut`
 * signals, in the order given (docs/TAPEOUT_INTERFACE.md §3.1).
 *
 * Identical gates are created once (NAND is commutative, so `nand(a, b)` and `nand(b, a)` are the
 * same gate). That is what shares sub-terms between outputs.
 */
import { type NandElement, type Netlist, MAX_PINS } from '../tap02.ts';

/** A handle to a signal inside one builder. Not a TAP-02 signal index until `build`. */
export type Signal = number;

interface Gate {
  a: Signal;
  b: Signal;
}

export class NetlistBuilder {
  readonly nIn: number;
  readonly #gates: Gate[] = [];
  readonly #memo = new Map<string, Signal>();

  constructor(nIn: number) {
    if (!Number.isInteger(nIn) || nIn < 0 || nIn > MAX_PINS) throw new RangeError(`nIn out of range: ${nIn}`);
    this.nIn = nIn;
  }

  /** Constant 0. */
  get zero(): Signal {
    return 0;
  }

  /** Constant 1. */
  get one(): Signal {
    return 1;
  }

  /** Input `i`, which `eval` reads from bit `i mod 8` of input byte `floor(i / 8)`. */
  input(i: number): Signal {
    if (!Number.isInteger(i) || i < 0 || i >= this.nIn) throw new RangeError(`no input ${i} (nIn = ${this.nIn})`);
    return 2 + i;
  }

  /** All inputs in order. */
  inputs(): Signal[] {
    return Array.from({ length: this.nIn }, (_, i) => 2 + i);
  }

  /** Number of distinct gates created so far (before `build` drops unused ones). */
  get gateCount(): number {
    return this.#gates.length;
  }

  #check(s: Signal): void {
    if (!Number.isInteger(s) || s < 0 || s >= 2 + this.nIn + this.#gates.length) {
      throw new RangeError(`unknown signal handle ${s}`);
    }
  }

  /** The one primitive: NOT (a AND b). */
  nand(a: Signal, b: Signal): Signal {
    this.#check(a);
    this.#check(b);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = `${lo},${hi}`;
    const known = this.#memo.get(key);
    if (known !== undefined) return known;
    this.#gates.push({ a: lo, b: hi });
    const handle = 2 + this.nIn + this.#gates.length - 1;
    this.#memo.set(key, handle);
    return handle;
  }

  /** NOT a = NAND(a, a). 1 gate. */
  not(a: Signal): Signal {
    return this.nand(a, a);
  }

  /** a AND b = NOT NAND(a, b). 2 gates. */
  and(a: Signal, b: Signal): Signal {
    return this.not(this.nand(a, b));
  }

  /** a OR b = NAND(NOT a, NOT b). 3 gates. */
  or(a: Signal, b: Signal): Signal {
    return this.nand(this.not(a), this.not(b));
  }

  /** AND of one or more signals, as a left-to-right chain: 2 gates per extra signal. */
  andAll(signals: readonly Signal[]): Signal {
    if (signals.length === 0) throw new RangeError('andAll needs at least one signal');
    return signals.slice(1).reduce((acc, s) => this.and(acc, s), signals[0]!);
  }

  /** OR of one or more signals, as a left-to-right chain. */
  orAll(signals: readonly Signal[]): Signal {
    if (signals.length === 0) throw new RangeError('orAll needs at least one signal');
    return signals.slice(1).reduce((acc, s) => this.or(acc, s), signals[0]!);
  }

  /**
   * Lays out the netlist with `outputs` as its last signals, in the given order.
   *
   * - Gates that no output depends on are dropped.
   * - An output must be the result of a gate that nothing else reads, because it has to move to
   *   the end. Where that does not hold (the output is an input or a constant, feeds another gate,
   *   or is listed twice) an equivalent copy is added: 1 extra gate for a gate, 2 for an input or
   *   a constant.
   *
   * The builder itself is not changed, and the result depends only on the calls made, so the same
   * source always gives the same netlist.
   */
  build(outputs: readonly Signal[]): Netlist {
    if (outputs.length < 1 || outputs.length > MAX_PINS) throw new RangeError(`nOut out of range: ${outputs.length}`);
    outputs.forEach((s) => this.#check(s));

    const firstGate = 2 + this.nIn;
    const gates: Gate[] = this.#gates.map((g) => ({ ...g }));
    const isGate = (s: Signal): boolean => s >= firstGate;
    const gateOf = (s: Signal): Gate => gates[s - firstGate]!;
    const add = (a: Signal, b: Signal): Signal => {
      gates.push({ a, b });
      return firstGate + gates.length - 1;
    };

    const readers = new Map<Signal, number>();
    for (const g of gates) {
      readers.set(g.a, (readers.get(g.a) ?? 0) + 1);
      if (g.b !== g.a) readers.set(g.b, (readers.get(g.b) ?? 0) + 1);
    }

    const claimed = new Set<Signal>();
    const finals: Signal[] = outputs.map((o) => {
      if (isGate(o) && !readers.has(o) && !claimed.has(o)) {
        claimed.add(o);
        return o;
      }
      if (isGate(o)) {
        // Same operands as the original: they are read by the original, so they are never outputs.
        const copy = add(gateOf(o).a, gateOf(o).b);
        claimed.add(copy);
        return copy;
      }
      const inverted = add(o, o);
      const copy = add(inverted, inverted);
      claimed.add(copy);
      return copy;
    });

    // Keep only gates some output depends on.
    const live = new Set<Signal>();
    const visit = (s: Signal): void => {
      if (!isGate(s) || live.has(s)) return;
      live.add(s);
      visit(gateOf(s).a);
      visit(gateOf(s).b);
    };
    finals.forEach(visit);

    // Creation order is already topological; the claimed outputs move to the end.
    const order: Signal[] = [];
    for (let s = firstGate; s < firstGate + gates.length; s++) {
      if (live.has(s) && !claimed.has(s)) order.push(s);
    }
    order.push(...finals);

    const index = new Map<Signal, number>();
    for (let s = 0; s < firstGate; s++) index.set(s, s);
    order.forEach((s, i) => index.set(s, firstGate + i));

    const elements: NandElement[] = order.map((s, i) => {
      const a = index.get(gateOf(s).a);
      const b = index.get(gateOf(s).b);
      const self = firstGate + i;
      if (a === undefined || b === undefined || a >= self || b >= self) {
        throw new Error(`builder bug: gate ${i} would read a signal that is not before it`);
      }
      return { op: 'nand', a, b };
    });

    return { nIn: this.nIn, nOut: outputs.length, elements };
  }
}
