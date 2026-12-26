import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'examples',
  base: './',
  build: { outDir: '../site', emptyOutDir: true },
  server: { allowedHosts: ['.ts.net'] },
  preview: { allowedHosts: ['.ts.net'] },
  test: { root: '.', include: ['src/**/*.test.ts', 'examples/**/*.test.ts'] },
});
