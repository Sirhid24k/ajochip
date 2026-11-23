import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { describe, expect, it } from 'vitest';
import { type PayoutMeta, META_FILE, NETLIST_FILE, buildPayoutArtifact, decode, fromHex, toHex } from '../src/index';

const read = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../out/${name}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

describe('committed build output (circuit/out)', () => {
  const artifact = buildPayoutArtifact();

  it('is exactly what the source builds (regenerate with `pnpm circuit:build`)', () => {
    expect(read(NETLIST_FILE)).toBe(artifact.netlistText);
    expect(read(META_FILE)).toBe(artifact.metaText);
  });

  it('builds the same bytes and hashes every time', () => {
    const again = buildPayoutArtifact();
    expect(again.netlistText).toBe(artifact.netlistText);
    expect(again.metaText).toBe(artifact.metaText);
  });

  it('metadata describes the committed bytes', () => {
    const bytes = fromHex(read(NETLIST_FILE).trim());
    const meta = JSON.parse(read(META_FILE)) as PayoutMeta;
    expect(meta.nIn).toBe(8);
    expect(meta.nOut).toBe(2);
    expect(meta.nState).toBe(0);
    expect(meta.bytes).toBe(bytes.length);
    expect(meta.bytes).toBe(7 * meta.nandCount);
    expect(meta.gateCount).toBe(decode(bytes).length);
    expect(meta.nandCount).toBe(meta.gateCount);
    expect(meta.latchCount).toBe(0);
    expect(meta.signals).toBe(2 + meta.nIn + meta.gateCount);
    expect(meta.keccak256).toBe(toHex(keccak_256(bytes)));
    expect(meta.sha256).toBe(`0x${createHash('sha256').update(bytes).digest('hex')}`);
    expect(meta.outputs).toEqual(['PAY', 'USE_COLLATERAL']);
  });

  it('keccak256 of known inputs is right (guards the hash library)', () => {
    expect(toHex(keccak_256(new Uint8Array()))).toBe('0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  });

  it('pins the netlist: a change here changes the circuit that gets taped out', () => {
    expect(artifact.meta.gateCount).toBe(16);
    expect(artifact.meta.keccak256).toBe('0xe0920b95c9c756e6dfb78a5e0be51b3dc630fb7a2fc3def2e093540edf5d7792');
  });
});
