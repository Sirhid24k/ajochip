/**
 * AjoChip circuit toolchain.
 *
 * Session 02: the payout rule reference model and its test vectors.
 * Session 03 adds the NAND netlist builder, the TAP-02 encoder and the simulator.
 * Facts about the on-chain format live in docs/TAPEOUT_INTERFACE.md; the rule in docs/CIRCUIT_SPEC.md.
 */
export * from './rule.ts';
export * from './vectors.ts';

/** TAP-02 opcode of a NAND record (`0x00 a:u24 b:u24`, 7 bytes). */
export const OPCODE_NAND = 0x00;
