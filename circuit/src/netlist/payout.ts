/**
 * The AjoChip payout rule as a NAND netlist (docs/CIRCUIT_SPEC.md §4–§5).
 *
 *   K              = b0 · b1 · b2 · b6 · b7        shared by both outputs      8 gates
 *   notPay         = NAND(K, b3)                                                1 gate
 *   PAY            = NOT notPay                    = K · b3                     1 gate
 *   USE_COLLATERAL = K · notPay · b4 · b5          = K · ¬b3 · b4 · b5          6 gates
 *                                                                              16 gates
 *
 * `K · notPay = K · ¬(K · b3) = K · ¬b3`, so the gate that PAY needs anyway also supplies the
 * `¬b3` of USE_COLLATERAL, and no separate NOT b3 is spent.
 */
import { type Netlist } from '../tap02.ts';
import { N_IN, N_OUT } from '../rule.ts';
import { NetlistBuilder } from './builder.ts';

export function buildPayoutNetlist(): Netlist {
  const b = new NetlistBuilder(N_IN);
  const [active, slotMatch, notPaid, allPaid, graceOver, shortfallCovered, collateralOk, notDefaulter] =
    b.inputs() as [number, number, number, number, number, number, number, number];

  const k = b.andAll([active, slotMatch, notPaid, collateralOk, notDefaulter]);
  const notPay = b.nand(k, allPaid);
  const pay = b.not(notPay);
  const useCollateral = b.andAll([k, notPay, graceOver, shortfallCovered]);

  // Output 0 = PAY (second-to-last signal), output 1 = USE_COLLATERAL (last signal).
  const netlist = b.build([pay, useCollateral]);
  if (netlist.nOut !== N_OUT) throw new Error('payout netlist must have 2 outputs');
  return netlist;
}
