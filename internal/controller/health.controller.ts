import { Request, Response, NextFunction } from 'express';
import { IHealthService } from '../service/health.service.js';

/**
 * Controller / Transport Layer
 * GET /api/v1/health
 *
 * Возвращает:
 *  HTTP 200 — сервис и все зависимости в порядке (status: "pass")
 *  HTTP 503 — БД недоступна (status: "fail")
 * Непредвиденные ошибки передаются в centralErrorHandler через next(error) (ЛР8, B5).
 */
export class HealthController {
  private readonly healthService: IHealthService;

  constructor(healthService: IHealthService) {
    this.healthService = healthService;
  }

  getHealth = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const healthData = await this.healthService.getHealth();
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
      next(error);
    }
  };
}
