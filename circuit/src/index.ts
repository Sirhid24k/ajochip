/**
 * AjoChip circuit toolchain.
 *
 * - rule.ts, vectors.ts: the payout rule reference model and its 256 test vectors (docs/CIRCUIT_SPEC.md)
 * - tap02.ts: TAP-02 netlist encoder, decoder and well-formedness check (docs/TAPEOUT_INTERFACE.md §3)
 * - sim.ts: evaluator with the on-chain bit order
 * - netlist/: NAND-only builder and the payout netlist
 * - artifact.ts: the committed build output in circuit/out/
 */
export * from './rule.ts';
export * from './vectors.ts';
export * from './tap02.ts';
export * from './sim.ts';
export * from './netlist/index.ts';
export * from './artifact.ts';
