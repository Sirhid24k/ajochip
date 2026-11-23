/**
 * TAP-02 evaluator: one beat of a circuit (TAP-02 §4), plus `eval` and `step` on byte strings with
 * the same bit order and the same lenient input read as the processor contracts (§5).
 *
 * Checked against the official TAP-02 vectors and against results captured from the processor
 * contracts on X Layer mainnet (circuit/vectors/xlayer-chain.json).
 */
import { type Circuit, packBits, refKey, unpackBits } from './tap02.ts';

/** Limits for evaluating netlists we did not build ourselves (TAP-02 §7, requirement 1). */
export interface SimLimits {
  /** Total gates including REF'd circuits. Default 1,000,000. */
  maxGates?: number;
  /** REF nesting depth. Default 16. */
  maxRefDepth?: number;
}

const DEFAULT_MAX_GATES = 1_000_000;
const DEFAULT_MAX_REF_DEPTH = 16;

function checkLimits(c: Circuit, limits: SimLimits | undefined): void {
  const maxGates = limits?.maxGates ?? DEFAULT_MAX_GATES;
  const maxRefDepth = limits?.maxRefDepth ?? DEFAULT_MAX_REF_DEPTH;
  if (c.gateCount > maxGates) throw new RangeError(`circuit has ${c.gateCount} gates, limit is ${maxGates}`);
  if (c.refDepth > maxRefDepth) throw new RangeError(`REF depth ${c.refDepth} exceeds limit ${maxRefDepth}`);
}

/**
 * One beat: from (state, inputs) to (newState, outputs), all as bit arrays.
 *
 * 1. signal 0 = 0, signal 1 = 1, signal 2 + i = inputs[i];
 * 2. elements in record order: NAND = 1 − (a AND b); LATCH = its bit of `state` (the previous
 *    beat's value); REF = one beat of the referenced circuit on its block of `state`;
 * 3. afterwards each LATCH's new state bit is the value of its `d` in this beat;
 * 4. outputs are the last `nOut` signals in index order.
 */
export function beat(
  c: Circuit,
  state: readonly number[],
  inputs: readonly number[],
): { newState: number[]; outputs: number[] } {
  if (state.length !== c.nState) throw new RangeError(`expected ${c.nState} state bits, got ${state.length}`);
  if (inputs.length !== c.nIn) throw new RangeError(`expected ${c.nIn} input bits, got ${inputs.length}`);

  const s: number[] = [0, 1];
  for (const v of inputs) s.push(v ? 1 : 0);
  const newState: number[] = state.map((v) => (v ? 1 : 0));

  c.elements.forEach((e, i) => {
    const base = c.stateBase[i]!;
    if (e.op === 'nand') {
      s.push(1 - (s[e.a]! & s[e.b]!));
    } else if (e.op === 'latch') {
      s.push(state[base] ? 1 : 0);
    } else {
      const sub = c.subs.get(refKey(e.cpu, e.id))!;
      const result = beat(
        sub,
        state.slice(base, base + sub.nState),
        e.ins.map((k) => s[k]!),
      );
      result.newState.forEach((v, k) => {
        newState[base + k] = v;
      });
      s.push(...result.outputs);
    }
  });

  c.elements.forEach((e, i) => {
    if (e.op === 'latch') newState[c.stateBase[i]!] = s[e.d]!;
  });

  return { newState, outputs: s.slice(s.length - c.nOut) };
}

/**
 * `eval(id, inputs)` as the processor contract computes it: packed inputs in, packed outputs out
 * (exactly `ceil(nOut / 8)` bytes). Throws for a circuit with state, as the contract reverts.
 */
export function evalBytes(c: Circuit, inputs: Uint8Array, limits?: SimLimits): Uint8Array {
  if (c.nState > 0) throw new Error('has latch: use step');
  checkLimits(c, limits);
  return packBits(beat(c, [], unpackBits(inputs, c.nIn)).outputs);
}

/** `step(id, state, inputs)` as the processor contract computes it. */
export function stepBytes(
  c: Circuit,
  state: Uint8Array,
  inputs: Uint8Array,
  limits?: SimLimits,
): { newState: Uint8Array; outputs: Uint8Array } {
  checkLimits(c, limits);
  const result = beat(c, unpackBits(state, c.nState), unpackBits(inputs, c.nIn));
  return { newState: packBits(result.newState), outputs: packBits(result.outputs) };
}
