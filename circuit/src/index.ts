/**
 * AjoChip circuit toolchain.
 *
 * Session 02 adds the payout rule model; session 03 adds the NAND netlist builder,
 * the TAP-02 encoder and the simulator. Facts about the on-chain format live in
 * docs/TAPEOUT_INTERFACE.md.
 */

/** TAP-02 opcode of a NAND record (`0x00 a:u24 b:u24`, 7 bytes). */
export const OPCODE_NAND = 0x00;

/** Number of input bits the payout rule reads (README, "The payout circuit"). */
export const PAYOUT_RULE_INPUTS = 8;
