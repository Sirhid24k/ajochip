import { describe, expect, it } from 'vitest';
import { xLayer } from '../src/chain';

describe('web scaffold', () => {
  it('targets X Layer mainnet', () => {
    expect(xLayer.id).toBe(196);
    expect(xLayer.nativeCurrency.symbol).toBe('OKB');
  });
});
