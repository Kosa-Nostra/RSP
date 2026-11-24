import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Модульные и HTTP-тесты запускаются одной командой без БД (ЛР7, ЛР8 K5).
    // Для интеграционных тестов с PostgreSQL используйте: npm run test:integration
    include: ['internal/**/*.test.ts', 'internal/**/*_test.ts'],
    exclude: ['internal/repository/postgres/repo_test.ts'],
  },
});
