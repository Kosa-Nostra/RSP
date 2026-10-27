import { Pool, PoolClient, DatabaseError } from 'pg';
import {
  ErrNotFound,
  ErrAlreadyExists,
  ErrConflict,
  ErrInvalidInput,
} from '../../domain/errors.js';

/**
 * Вспомогательный класс для подключения к PostgreSQL с пулом соединений и retry.
 * Используется всеми PostgreSQL-репозиториями.
 */
export class DbPool {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  get instance(): Pool {
    return this.pool;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Создает пул соединений с PostgreSQL с повторными попытками подключения.
 * Повторные попытки нужны, т.к. приложение и БД запускаются одновременно
 * и СУБД может ещё инициализироваться.
 */
export async function createPool(connectionString: string, maxConns = 10, retries = 5): Promise<DbPool> {
  const pool = new Pool({
    connectionString,
    max: maxConns,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  let lastError: Error | undefined;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      // Тестовый запрос — проверяем, что СУБД готова
      const client = await pool.connect();
      client.release();
      console.log(`[DB] Соединение установлено (попытка ${attempt}/${retries})`);
      return new DbPool(pool);
    } catch (err) {
      lastError = err as Error;
      console.warn(`[DB] Попытка ${attempt}/${retries} не удалась: ${lastError.message}. Повтор через 3 сек...`);
      await new Promise((r) => setTimeout(r, 3_000));
    }
  }
  throw new Error(`[DB] Не удалось подключиться к PostgreSQL после ${retries} попыток: ${lastError?.message}`);
}

/**
 * Проверяет соединение с БД — используется в health-check эндпоинте.
 */
export async function pingDb(pool: DbPool): Promise<number> {
  const start = performance.now();
  const client = await pool.instance.connect();
  await client.query('SELECT 1');
  client.release();
  return Math.round((performance.now() - start) * 100) / 100;
}

/**
 * Преобразует PostgreSQL-специфичные ошибки (SQLSTATE коды) в доменные ошибки.
 *
 * Таблица маппинга кодов ошибок СУБД → доменные ошибки → HTTP-статусы:
 *  23505 (unique_violation)         → ErrAlreadyExists → 409 Conflict
 *  23503 (foreign_key_violation)    → ErrConflict      → 409 Conflict
 *  23514 (check_violation)          → ErrInvalidInput  → 400 Bad Request
 *  22P02 (invalid_text_representation) → ErrInvalidInput → 400 Bad Request
 *  no rows                          → ErrNotFound      → 404 Not Found
 */
export function mapDbError(err: unknown): Error {
  if (err instanceof DatabaseError) {
    switch (err.code) {
      case '23505': return new ErrAlreadyExists(err.detail ?? err.message);
      case '23503': return new ErrConflict(err.detail ?? err.message);
      case '23514': return new ErrInvalidInput(err.detail ?? err.message);
      case '22P02': return new ErrInvalidInput(err.message);
    }
  }
  return err instanceof Error ? err : new Error(String(err));
}
