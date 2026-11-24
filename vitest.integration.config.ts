import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Интеграционные тесты репозиториев (ЛР6) — требуют запущенного PostgreSQL
    testTimeout: 30_000,
    hookTimeout: 30_000,
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
    include: ['internal/repository/postgres/repo_test.ts'],
  },
});
