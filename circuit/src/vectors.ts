import { INPUT_BITS, N_IN, N_OUT, OUTPUT_BITS, decide, hexByte, outputByte } from './rule.ts';

export interface PayoutVector {
  /** The input byte as a number: `b0 | b1 << 1 | … | b7 << 7`. */
  bits: number;
  /** The same byte as hex, as passed to `eval(id, inputs)`. */
  inputs: string;
  pay: boolean;
  useCollateral: boolean;
  /** The byte `eval` must return: PAY in bit 0, USE_COLLATERAL in bit 1. */
  output: string;
}

export interface PayoutVectorFile {
  format: 'ajochip-payout-vectors/1';
  spec: string;
  rule: { pay: string; useCollateral: string; hold: string };
  nIn: number;
  nOut: number;
  inputBits: readonly string[];
  outputBits: readonly string[];
  packing: string;
  cases: PayoutVector[];
}

/** All 256 input cases with the expected outputs, in order of `bits`. */
export function buildVectors(): PayoutVectorFile {
  const cases: PayoutVector[] = [];
  for (let bits = 0; bits < 256; bits++) {
    const decision = decide(bits);
    cases.push({
      bits,
      inputs: hexByte(bits),
      pay: decision.pay,
      useCollateral: decision.useCollateral,
      output: hexByte(outputByte(decision)),
    });
  }
  return {
    format: 'ajochip-payout-vectors/1',
    spec: 'docs/CIRCUIT_SPEC.md',
    rule: {
      pay: 'b0 & b1 & b2 & b3 & b6 & b7',
      useCollateral: 'b0 & b1 & b2 & !b3 & b4 & b5 & b6 & b7',
      hold: 'neither',
    },
    nIn: N_IN,
    nOut: N_OUT,
    inputBits: INPUT_BITS,
    outputBits: OUTPUT_BITS,
    packing: 'bit i of a vector is bit (i mod 8) of byte floor(i / 8); LSB first (TAP-02 §5)',
    cases,
  };
}

/** The file content: stable formatting, one case per line, LF line endings. */
export function serializeVectors(file: PayoutVectorFile): string {
  const { cases, ...header } = file;
  const head = JSON.stringify(header, null, 2).replace(/\n\}$/, ',\n  "cases": [\n');
  const body = cases.map((c) => `    ${JSON.stringify(c)}`).join(',\n');
  return `${head}${body}\n  ]\n}\n`;
}
