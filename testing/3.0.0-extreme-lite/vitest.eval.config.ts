import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const testingDir = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(testingDir, '../..');

export default defineConfig({
  root: sourceRoot,
  resolve: {
    alias: {
      '@': path.resolve(sourceRoot, 'src'),
    },
  },
  test: {
    include: ['testing/3.0.0-extreme-lite/*.spec.ts'],
  },
});
