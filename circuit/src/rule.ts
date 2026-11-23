/**
 * AjoChip payout rule: TypeScript reference model.
 *
 * Normative text: docs/CIRCUIT_SPEC.md. The Solidity mirror is contracts/src/PayoutRule.sol and the
 * TapeOut circuit (session 03) must compute the same function. All three are checked against
 * circuit/vectors/payout.json (all 256 inputs).
 */

/** Input bit positions. Bit `i` is bit `i` of the single `eval` input byte (LSB first, TAP-02 §5). */
export const INPUT_BITS = [
  'ACTIVE',
  'SLOT_MATCH',
  'NOT_PAID',
  'ALL_PAID',
  'GRACE_OVER',
  'SHORTFALL_COVERED',
  'COLLATERAL_OK',
  'NOT_DEFAULTER',
] as const;

export type InputBit = (typeof INPUT_BITS)[number];

/** Output bit positions in the single `eval` output byte (LSB first). */
export const OUTPUT_BITS = ['PAY', 'USE_COLLATERAL'] as const;

export const N_IN = 8;
export const N_OUT = 2;

/** The rule's inputs by name. See docs/CIRCUIT_SPEC.md §3 for how the contract computes each one. */
export interface Flags {
  /** b0: the circle has started and is not finished, cancelled or dissolved. */
  active: boolean;
  /** b1: the round being claimed is the current round. */
  slotMatch: boolean;
  /** b2: the round being claimed has not been paid out. */
  notPaid: boolean;
  /** b3: every member's contribution for the current round is in. */
  allPaid: boolean;
  /** b4: the current round's due date plus the grace period has passed. */
  graceOver: boolean;
  /** b5: every member who has not paid the current round has at least one contribution of collateral. */
  shortfallCovered: boolean;
  /** b6: the recipient's locked collateral is at its required level. */
  collateralOk: boolean;
  /** b7: the recipient has paid the current round and has no uncured missed rounds. */
  notDefaulter: boolean;
}

export interface Decision {
  pay: boolean;
  useCollateral: boolean;
}

/** PAY needs b0, b1, b2, b3, b6, b7 set; b4 and b5 are ignored. */
export const PAY_MASK = 0b1100_1111; // 0xCF
/** USE_COLLATERAL needs every bit set except b3 (ALL_PAID), which must be clear. */
export const USE_COLLATERAL_PATTERN = 0b1111_0111; // 0xF7

/** Output byte values returned by the circuit's `eval`. `0x03` never occurs. */
export const OUTPUT_HOLD = 0x00;
export const OUTPUT_PAY = 0x01;
export const OUTPUT_USE_COLLATERAL = 0x02;

function assertByte(bits: number): void {
  if (!Number.isInteger(bits) || bits < 0 || bits > 0xff) {
    throw new RangeError(`bits must be an integer from 0 to 255, got ${bits}`);
  }
}

/**
 * The payout rule.
 *
 *   PAY            = b0·b1·b2·b3·b6·b7
 *   USE_COLLATERAL = b0·b1·b2·¬b3·b4·b5·b6·b7
 *   HOLD           = neither
 */
export function decide(bits: number): Decision {
  assertByte(bits);
  return {
    pay: (bits & PAY_MASK) === PAY_MASK,
    useCollateral: bits === USE_COLLATERAL_PATTERN,
  };
}

/** Packs named flags into the input byte: `b0 | b1 << 1 | … | b7 << 7`. */
export function encodeFlags(flags: Flags): number {
  return (
    (flags.active ? 1 << 0 : 0) |
    (flags.slotMatch ? 1 << 1 : 0) |
    (flags.notPaid ? 1 << 2 : 0) |
    (flags.allPaid ? 1 << 3 : 0) |
    (flags.graceOver ? 1 << 4 : 0) |
    (flags.shortfallCovered ? 1 << 5 : 0) |
    (flags.collateralOk ? 1 << 6 : 0) |
    (flags.notDefaulter ? 1 << 7 : 0)
  );
}

/** Inverse of `encodeFlags`. */
export function decodeFlags(bits: number): Flags {
  assertByte(bits);
  const bit = (i: number): boolean => ((bits >> i) & 1) === 1;
  return {
    active: bit(0),
    slotMatch: bit(1),
    notPaid: bit(2),
    allPaid: bit(3),
    graceOver: bit(4),
    shortfallCovered: bit(5),
    collateralOk: bit(6),
    notDefaulter: bit(7),
  };
}

/** `decide` from named flags. */
export function decideFlags(flags: Flags): Decision {
  return decide(encodeFlags(flags));
}

/** The byte the circuit's `eval` returns for a decision: PAY in bit 0, USE_COLLATERAL in bit 1. */
export function outputByte(decision: Decision): number {
  return (decision.pay ? OUTPUT_PAY : 0) | (decision.useCollateral ? OUTPUT_USE_COLLATERAL : 0);
}

/** Inverse of `outputByte`. Bits above bit 1 must be zero (TAP-02 §5 zero padding). */
export function parseOutputByte(byte: number): Decision {
  assertByte(byte);
  if (byte > 0b11) throw new RangeError(`output byte has padding bits set: ${byte}`);
  return { pay: (byte & OUTPUT_PAY) !== 0, useCollateral: (byte & OUTPUT_USE_COLLATERAL) !== 0 };
}

/** One byte as `0x`-prefixed lowercase hex, the form `eval` takes and returns. */
export function hexByte(byte: number): string {
  assertByte(byte);
  return `0x${byte.toString(16).padStart(2, '0')}`;
}
