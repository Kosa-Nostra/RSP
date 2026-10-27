import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Тесты интеграционные — таймаут увеличен для работы с реальной БД
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Запускаем последовательно (не параллельно), т.к. тесты изменяют реальную БД
    pool: 'forks',
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
    include: ['internal/**/*.test.ts', 'internal/**/*_test.ts'],
  },
});
