import { defineConfig } from 'vitest/config';

/** Some tests play millions of ticks. */
const PATIENCE = 60_000;

export default defineConfig({ test: { include: ['src/**/*.test.ts', 'examples/**/*.test.ts'], testTimeout: PATIENCE } });
