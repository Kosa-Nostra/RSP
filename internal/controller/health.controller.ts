import { Request, Response } from 'express';
import { IHealthService } from '../service/health.service.js';

/**
 * Controller / Transport Layer (HTTP Handlers):
 * Принимает HTTP-запрос, вызывает метод бизнес-логики и формирует HTTP-ответ.
 * Не содержит бизнес-логики и не обращается к БД.
 */
export class HealthController {
  private readonly healthService: IHealthService;

  constructor(healthService: IHealthService) {
    this.healthService = healthService;
  }

  /**
   * GET /api/v1/health или GET /health
   * Возвращает статус 200 OK и JSON с информацией о сервисе
   */
  getHealth = async (_req: Request, res: Response): Promise<void> => {
    try {
      const healthData = await this.healthService.getHealth();

      // Форматируем ответ строго в соответствии со спецификацией ЛР3
      res.status(200).json({
        status: healthData.status,
        app_name: healthData.appName,
        version: healthData.version,
        environment: healthData.environment,
        uptime: `${healthData.uptime}s`,
        timestamp: healthData.timestamp,
        checks: healthData.checks,
      });
    } catch (error) {
      // Баг-фри обработка непредвиденных ошибок
      res.status(500).json({
        status: 'fail',
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  };
}
