import { AppConfig } from '../config/config.js';
import { IHealthRepository } from '../repository/health.repository.js';

/**
 * Модель данных статуса здоровья приложения (Domain / Service Layer)
 * Не привязана к HTTP-протоколу и может использоваться в gRPC, CLI, WebSocket и т.д.
 */
export interface SystemHealthInfo {
  status: 'pass' | 'fail';
  appName: string;
  version: string;
  environment: string;
  uptime: number;
  timestamp: string;
  checks?: {
    database: {
      status: 'up' | 'down';
      latencyMs: number;
      database: string;
    };
  };
}

export interface IHealthService {
  getHealth(): Promise<SystemHealthInfo>;
}

export class HealthService implements IHealthService {
  private readonly config: AppConfig;
  private readonly healthRepo: IHealthRepository;
  private readonly startTime: number;

  constructor(healthRepo: IHealthRepository, config: AppConfig) {
    this.healthRepo = healthRepo;
    this.config = config;
    this.startTime = Date.now();
  }

  /**
   * Сценарий проверки работоспособности сервиса (Use Case)
   * Рассчитывает время непрерывной работы (uptime), опрашивает зависимости и агрегирует статус
   */
  async getHealth(): Promise<SystemHealthInfo> {
    const uptimeSeconds = Math.round((Date.now() - this.startTime) / 1000);
    const dbHealth = await this.healthRepo.checkDatabaseHealth();

    const isSystemHealthy = dbHealth.status === 'up';

    return {
      status: isSystemHealthy ? 'pass' : 'fail',
      appName: this.config.appName,
      version: this.config.version,
      environment: this.config.appEnv,
      uptime: uptimeSeconds,
      timestamp: new Date().toISOString(),
      checks: {
        database: dbHealth,
      },
    };
  }
}
