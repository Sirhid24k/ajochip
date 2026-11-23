import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

// DeWEB constraints (docs/TAPEOUT_INTERFACE.md §5):
// - relative asset paths, because the origin differs per shell (gateway vs tape://)
// - no source maps and no off-chain references in the published bundle
export default defineConfig({
  base: './',
  plugins: [preact()],
  build: {
    target: 'es2022',
    sourcemap: false,
    assetsInlineLimit: 0,
    reportCompressedSize: true,
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
