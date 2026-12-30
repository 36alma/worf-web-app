import {defineConfig} from 'vitest/config';
import path from 'path';

// The zone of the users. In UTC, where CI runs, mistakes between local time and UTC would stay hidden.
process.env.TZ = 'Europe/Budapest';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // Git worktrees under .claude/ hold full checkouts of this repo, so without
    // this the whole suite runs once per worktree against stale sources.
    exclude: ['**/node_modules/**', '**/dist/**', '**/.next/**', '**/.claude/worktrees/**'],
    // Its middleware imports `next/server` without an extension, which only a bundler resolves.
    server: {deps: {inline: ['next-intl']}},
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary', 'html'],
      // Every script, tested or not, so that one without a test fails the thresholds. Components (`.tsx`) are not measured.
      include: ['{app,components,hooks,i18n,lib,src}/**/*.ts', '*.ts'],
      exclude: ['**/*.tsx', '**/__tests__/**', '**/*.d.ts', '*.config.ts'],
      thresholds: {perFile: true, statements: 80, functions: 80, lines: 80, branches: 60},
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
