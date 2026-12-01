import { AppConfig } from '../config/config.js';
import { IHealthRepository } from '../repository/health.repository.js';

export interface SystemHealthInfo {
  status: 'UP' | 'DOWN';
  db: 'UP' | 'DOWN';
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

/**
 * HealthService — диагностическая проверка состояния сервиса и PostgreSQL (ЛР10, Ф1).
 */
export class HealthService implements IHealthService {
  private readonly config: AppConfig;
  private readonly healthRepo: IHealthRepository;
  private readonly startTime: number;

  constructor(healthRepo: IHealthRepository, config: AppConfig) {
    this.healthRepo = healthRepo;
    this.config = config;
    this.startTime = Date.now();
  }

  async getHealth(): Promise<SystemHealthInfo> {
    const uptimeSeconds = Math.round((Date.now() - this.startTime) / 1000);
    const dbHealth = await this.healthRepo.checkDatabaseHealth();
    const isSystemHealthy = dbHealth.status === 'up';

    return {
      status: isSystemHealthy ? 'UP' : 'DOWN',
      db: isSystemHealthy ? 'UP' : 'DOWN',
      appName: this.config.appName,
      version: this.config.version,
      environment: this.config.appEnv,
      uptime: uptimeSeconds,
      timestamp: new Date().toISOString(),
      checks: { database: dbHealth },
    };
  }
}
