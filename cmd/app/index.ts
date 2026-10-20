import express from 'express';
import cors from 'cors';
import { Pool } from 'pg';
import { loadConfig } from '../../internal/config/config.js';
import {
  HealthRepositoryPostgres,
  HealthRepositoryMock,
} from '../../internal/repository/health.repository.js';
import { HealthService } from '../../internal/service/health.service.js';
import { HealthController } from '../../internal/controller/health.controller.js';

/**
 * Composition Root / Bootstrap
 * Отвечает за:
 * 1. Загрузку конфигурации из .env
 * 2. Создание пула соединений с PostgreSQL (с повторными попытками подключения)
 * 3. Инициализацию слоев (Repository → Service → Controller) — Dependency Injection
 * 4. Настройку маршрутизации и middleware Express
 * 5. Запуск HTTP-сервера и Graceful Shutdown
 */
async function bootstrap(): Promise<void> {
  // 1. Конфигурация
  const config = loadConfig();

  // 2. Пул соединений с PostgreSQL (ЛР5: повторные попытки подключения)
  //    Если DB_HOST не задан или БД недоступна — запускаемся в fallback-режиме (mock)
  let pool: Pool | null = null;
  let healthRepository;

  if (config.db.host && config.db.password) {
    try {
      pool = new Pool({
        connectionString: config.db.connectionString,
        max: config.db.maxConns,           // ЛР5: пул ограниченного размера
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      });

      // Проверка соединения с повторными попытками
      let connected = false;
      for (let attempt = 1; attempt <= 5; attempt++) {
        try {
          const client = await pool.connect();
          client.release();
          console.log(`[DB] PostgreSQL соединение установлено (попытка ${attempt}/5)`);
          connected = true;
          break;
        } catch (err) {
          console.warn(`[DB] Попытка ${attempt}/5 не удалась: ${(err as Error).message}`);
          if (attempt < 5) await new Promise((r) => setTimeout(r, 3_000));
        }
      }

      healthRepository = connected
        ? new HealthRepositoryPostgres(pool, config.db.name)
        : new HealthRepositoryMock(config.db.name);

    } catch {
      console.warn('[DB] Не удалось создать пул, работаем без БД (mock)');
      healthRepository = new HealthRepositoryMock(config.db.name);
    }
  } else {
    console.warn('[DB] Переменные DB_HOST/DB_PASSWORD не заданы — работаем без БД (mock)');
    healthRepository = new HealthRepositoryMock(config.db.name);
  }

  // 3. Dependency Injection: Repository → Service → Controller
  const healthService = new HealthService(healthRepository, config);
  const healthController = new HealthController(healthService);

  // 4. Настройка Express
  const app = express();
  app.use(cors());
  app.use(express.json());

  // Логгер запросов
  app.use((req, _res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });

  // 5. Маршруты
  // GET /api/v1/health — основной эндпоинт (ЛР5: проверяет состояние PostgreSQL)
  // Возвращает 200 когда БД доступна, 503 когда недоступна
  app.get('/api/v1/health', healthController.getHealth);
  app.get('/health', healthController.getHealth);  // алиас для Kubernetes/Docker

  app.get('/', (_req, res) => {
    res.json({
      message: `Welcome to ${config.appName}`,
      version: config.version,
      environment: config.appEnv,
      health: '/api/v1/health',
    });
  });

  // 6. Запуск сервера
  const server = app.listen(config.port, () => {
    console.log('========================================================');
    console.log(`🚀 Сервис "${config.appName}" запущен`);
    console.log(`🌍 Окружение:    ${config.appEnv}`);
    console.log(`📡 Порт:         ${config.port}`);
    console.log(`🩺 Health-check: http://localhost:${config.port}/api/v1/health`);
    console.log('========================================================');
  });

  // Graceful Shutdown
  const shutdown = (signal: string) => {
    console.log(`\n[Shutdown] Получен ${signal}. Завершение...`);
    server.close(async () => {
      if (pool) await pool.end();
      console.log('[Shutdown] Сервер и пул БД остановлены.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('Критическая ошибка при запуске:', err);
  process.exit(1);
});
