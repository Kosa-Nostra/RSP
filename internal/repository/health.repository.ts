import type { Pool } from 'pg';

/**
 * Data Access Layer (Repository):
 * Проверка реального соединения с PostgreSQL.
 * Используется health-check эндпоинтом.
 */
export interface DatabaseHealth {
  status: 'up' | 'down';
  latencyMs: number;
  database: string;
}

export interface IHealthRepository {
  checkDatabaseHealth(): Promise<DatabaseHealth>;
}

/**
 * Реализация без реальной БД (для запуска без Docker)
 */
export class HealthRepositoryMock implements IHealthRepository {
  constructor(private readonly dbName: string = 'strength_planner_db') {}

  async checkDatabaseHealth(): Promise<DatabaseHealth> {
    const start = performance.now();
    await new Promise((resolve) => setTimeout(resolve, 2));
    return {
      status: 'up',
      latencyMs: Math.round((performance.now() - start) * 100) / 100,
      database: this.dbName,
    };
  }
}

/**
 * Реализация с реальным PostgreSQL — выполняет SELECT 1
 * для проверки готовности пула соединений.
 */
export class HealthRepositoryPostgres implements IHealthRepository {
  constructor(
    private readonly pool: Pool,
    private readonly dbName: string,
  ) {}

  async checkDatabaseHealth(): Promise<DatabaseHealth> {
    const start = performance.now();
    let client;
    try {
      client = await this.pool.connect();
      await client.query('SELECT 1');
      return {
        status: 'up',
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
        database: this.dbName,
      };
    } catch {
      return {
        status: 'down',
        latencyMs: Math.round((performance.now() - start) * 100) / 100,
        database: this.dbName,
      };
    } finally {
      client?.release();
    }
  }
}
