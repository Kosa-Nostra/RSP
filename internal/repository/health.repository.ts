/**
 * Data Access Layer (Repository):
 * Отвечает за проверку состояния хранилищ данных (СУБД PostgreSQL, кэш Redis и т.д.).
 * Предоставляет слою бизнес-логики абстрактный интерфейс.
 */

export interface DatabaseHealth {
  status: 'up' | 'down';
  latencyMs: number;
  database: string;
}

export interface IHealthRepository {
  checkDatabaseHealth(): Promise<DatabaseHealth>;
}

export class HealthRepository implements IHealthRepository {
  private readonly dbName: string;

  constructor(dbName: string = 'strength_planner_db') {
    this.dbName = dbName;
  }

  /**
   * Имитация проверки подключения к базе данных
   * (в дальнейших лабораторных работах здесь будет реальный ping к PostgreSQL / пулу соединений)
   */
  async checkDatabaseHealth(): Promise<DatabaseHealth> {
    const start = performance.now();
    // Имитируем небольшую задержку проверки соединения (например, 1-2 мс)
    await new Promise((resolve) => setTimeout(resolve, 2));
    const latencyMs = Math.round((performance.now() - start) * 100) / 100;

    return {
      status: 'up',
      latencyMs,
      database: this.dbName,
    };
  }
}
