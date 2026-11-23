import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  INPUT_BITS,
  OUTPUT_HOLD,
  OUTPUT_PAY,
  OUTPUT_USE_COLLATERAL,
  PAY_MASK,
  USE_COLLATERAL_PATTERN,
  buildVectors,
  decide,
  decideFlags,
  decodeFlags,
  encodeFlags,
  hexByte,
  outputByte,
  parseOutputByte,
  serializeVectors,
  type Flags,
  type PayoutVectorFile,
} from '../src/index';

const ALL = Array.from({ length: 256 }, (_, bits) => bits);

/** The formulas of docs/CIRCUIT_SPEC.md §4, written from named flags and independent of the bit masks. */
function formula(f: Flags) {
  const common = f.active && f.slotMatch && f.notPaid && f.collateralOk && f.notDefaulter;
  return {
    pay: common && f.allPaid,
    useCollateral: common && !f.allPaid && f.graceOver && f.shortfallCovered,
  };
}

const ALL_TRUE: Flags = {
  active: true,
  slotMatch: true,
  notPaid: true,
  allPaid: true,
  graceOver: true,
  shortfallCovered: true,
  collateralOk: true,
  notDefaulter: true,
};

describe('payout rule', () => {
  it('matches the formulas on all 256 inputs', () => {
    for (const bits of ALL) {
      expect(decide(bits), `bits ${hexByte(bits)}`).toEqual(formula(decodeFlags(bits)));
    }
  });

  it('never returns PAY and USE_COLLATERAL together', () => {
    for (const bits of ALL) {
      const d = decide(bits);
      expect(d.pay && d.useCollateral, `bits ${hexByte(bits)}`).toBe(false);
    }
  });

  it('has exactly 4 PAY inputs, 1 USE_COLLATERAL input and 251 HOLD inputs', () => {
    const pay = ALL.filter((b) => decide(b).pay);
    const use = ALL.filter((b) => decide(b).useCollateral);
    const hold = ALL.filter((b) => !decide(b).pay && !decide(b).useCollateral);
    expect(pay).toEqual([0xcf, 0xdf, 0xef, 0xff]);
    expect(use).toEqual([0xf7]);
    expect(hold).toHaveLength(251);
    expect(PAY_MASK).toBe(0xcf);
    expect(USE_COLLATERAL_PATTERN).toBe(0xf7);
  });

  it('PAY ignores GRACE_OVER and SHORTFALL_COVERED', () => {
    for (const graceOver of [false, true]) {
      for (const shortfallCovered of [false, true]) {
        expect(decideFlags({ ...ALL_TRUE, graceOver, shortfallCovered })).toEqual({ pay: true, useCollateral: false });
      }
    }
  });

  it('clearing any required flag turns PAY into HOLD', () => {
    for (const key of ['active', 'slotMatch', 'notPaid', 'collateralOk', 'notDefaulter'] as const) {
      expect(decideFlags({ ...ALL_TRUE, [key]: false }), key).toEqual({ pay: false, useCollateral: false });
    }
  });

  it('USE_COLLATERAL needs a shortfall, the grace period over and the shortfall covered', () => {
    const shortfall: Flags = { ...ALL_TRUE, allPaid: false };
    expect(decideFlags(shortfall)).toEqual({ pay: false, useCollateral: true });
    expect(decideFlags({ ...shortfall, graceOver: false })).toEqual({ pay: false, useCollateral: false });
    expect(decideFlags({ ...shortfall, shortfallCovered: false })).toEqual({ pay: false, useCollateral: false });
    for (const key of ['active', 'slotMatch', 'notPaid', 'collateralOk', 'notDefaulter'] as const) {
      expect(decideFlags({ ...shortfall, [key]: false }), key).toEqual({ pay: false, useCollateral: false });
    }
  });

  it('rejects values that are not a byte', () => {
    for (const bad of [-1, 256, 1.5, Number.NaN]) {
      expect(() => decide(bad)).toThrow(RangeError);
    }
  });
});

describe('flag packing', () => {
  it('puts flag i in bit i, LSB first', () => {
    const keys = Object.keys(ALL_TRUE) as (keyof Flags)[];
    expect(keys).toHaveLength(INPUT_BITS.length);
    keys.forEach((key, i) => {
      const none = Object.fromEntries(keys.map((k) => [k, false])) as unknown as Flags;
      expect(encodeFlags({ ...none, [key]: true }), key).toBe(1 << i);
    });
    expect(encodeFlags(ALL_TRUE)).toBe(0xff);
  });

  it('round-trips every byte', () => {
    for (const bits of ALL) expect(encodeFlags(decodeFlags(bits))).toBe(bits);
  });
});

describe('output byte', () => {
  it('is 0x00 for HOLD, 0x01 for PAY and 0x02 for USE_COLLATERAL', () => {
    expect(outputByte({ pay: false, useCollateral: false })).toBe(OUTPUT_HOLD);
    expect(outputByte({ pay: true, useCollateral: false })).toBe(OUTPUT_PAY);
    expect(outputByte({ pay: false, useCollateral: true })).toBe(OUTPUT_USE_COLLATERAL);
    expect([OUTPUT_HOLD, OUTPUT_PAY, OUTPUT_USE_COLLATERAL]).toEqual([0, 1, 2]);
  });

  it('round-trips and never produces 0x03', () => {
    for (const bits of ALL) {
      const d = decide(bits);
      expect(outputByte(d)).not.toBe(0x03);
      expect(parseOutputByte(outputByte(d))).toEqual(d);
    }
    expect(() => parseOutputByte(0x04)).toThrow(RangeError);
  });
});

describe('vectors file', () => {
  const path = fileURLToPath(new URL('../vectors/payout.json', import.meta.url));
  const onDisk = JSON.parse(readFileSync(path, 'utf8')) as PayoutVectorFile;

  it('is exactly what the reference model generates (regenerate with `pnpm vectors`)', () => {
    expect(onDisk).toEqual(JSON.parse(serializeVectors(buildVectors())));
  });

  it('has all 256 cases in order, each matching the formulas', () => {
    expect(onDisk.cases).toHaveLength(256);
    onDisk.cases.forEach((c, i) => {
      expect(c.bits).toBe(i);
      expect(c.inputs).toBe(hexByte(i));
      const want = formula(decodeFlags(i));
      expect({ pay: c.pay, useCollateral: c.useCollateral }, c.inputs).toEqual(want);
      expect(c.output).toBe(hexByte(outputByte(want)));
    });
  });
});
