import { describe, expect, it } from 'vitest';
import { OPCODE_NAND, PAYOUT_RULE_INPUTS } from '../src/index';

describe('circuit scaffold', () => {
  it('exports the TAP-02 NAND opcode and the rule input width', () => {
    expect(OPCODE_NAND).toBe(0x00);
    expect(PAYOUT_RULE_INPUTS).toBe(8);
  });
});
