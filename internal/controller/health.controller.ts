import { Request, Response, NextFunction } from 'express';
import { IHealthService } from '../service/health.service.js';

/**
 * Controller / Transport Layer
 * GET /api/v1/health
 *
 * Возвращает (ЛР10, Ф1):
 *  HTTP 200 — сервис и PostgreSQL доступны ({"status":"UP","db":"UP", ...})
 *  HTTP 503 — БД недоступна ({"status":"DOWN","db":"DOWN", ...})
 */
export class HealthController {
  private readonly healthService: IHealthService;

  constructor(healthService: IHealthService) {
    this.healthService = healthService;
  }

  getHealth = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const healthData = await this.healthService.getHealth();
      const httpStatus = healthData.status === 'UP' ? 200 : 503;

      res.status(httpStatus).json({
        status: healthData.status,
        db: healthData.db,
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
