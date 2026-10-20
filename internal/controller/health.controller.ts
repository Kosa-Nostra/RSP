import { Request, Response } from 'express';
import { IHealthService } from '../service/health.service.js';

/**
 * Controller / Transport Layer
 * GET /api/v1/health
 *
 * Возвращает:
 *  HTTP 200 — сервис и все зависимости в порядке (status: "pass")
 *  HTTP 503 — БД недоступна (status: "fail") — Kubernetes/балансировщик
 *             перестанет направлять трафик на этот инстанс
 */
export class HealthController {
  private readonly healthService: IHealthService;

  constructor(healthService: IHealthService) {
    this.healthService = healthService;
  }

  getHealth = async (_req: Request, res: Response): Promise<void> => {
    try {
      const healthData = await this.healthService.getHealth();

      // HTTP-статус зависит от состояния зависимостей (ЛР5 требование)
      const httpStatus = healthData.status === 'pass' ? 200 : 503;

      res.status(httpStatus).json({
        status: healthData.status,
        app_name: healthData.appName,
        version: healthData.version,
        environment: healthData.environment,
        uptime: `${healthData.uptime}s`,
        timestamp: healthData.timestamp,
        checks: healthData.checks,
      });
    } catch (error) {
      res.status(500).json({
        status: 'fail',
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  };
}
