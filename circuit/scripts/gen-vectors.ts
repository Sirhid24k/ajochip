// Writes circuit/vectors/payout.json from the reference model. Run: pnpm --filter @ajochip/circuit vectors
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildVectors, serializeVectors } from '../src/vectors.ts';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'vectors', 'payout.json');
mkdirSync(dirname(out), { recursive: true });
const file = buildVectors();
writeFileSync(out, serializeVectors(file));
console.log(`wrote ${file.cases.length} cases to ${out}`);
