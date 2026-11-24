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

// ЛР7: Импорт новых слоёв
import { UserRepository } from '../../internal/repository/postgres/user_repo.js';
import { ExerciseRepository } from '../../internal/repository/postgres/exercise_repo.js';
import { ProgramRepository } from '../../internal/repository/postgres/program_repo.js';
import { ExerciseService } from '../../internal/service/exercise.service.js';
import { ProgramService } from '../../internal/service/program.service.js';
import { ExerciseController } from '../../internal/controller/exercise.controller.js';
import { ProgramController } from '../../internal/controller/program.controller.js';
import { centralErrorHandler } from '../../internal/middleware/error.middleware.js';

/**
 * Composition Root / Bootstrap (ЛР7)
 * Порядок инициализации: Repository → Service → Controller → Router → Middleware
 *
 * Dependency Injection выполняется здесь (Composition Root):
 * сервисы получают репозитории, контроллеры получают сервисы.
 */
async function bootstrap(): Promise<void> {
  // 1. Конфигурация
  const config = loadConfig();

  // 2. Пул соединений с PostgreSQL (с повторными попытками)
  let pool: Pool | null = null;
  let healthRepository;

  if (config.db.host && config.db.password) {
    try {
      pool = new Pool({
        connectionString: config.db.connectionString,
        max: config.db.maxConns,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
      });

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

  // ЛР7: Инициализация репозиториев, сервисов и контроллеров для Exercise и Program
  let exerciseController: ExerciseController | null = null;
  let programController: ProgramController | null = null;

  if (pool) {
    // Репозитории получают пул соединений
    const exerciseRepo = new ExerciseRepository(pool);
    const programRepo = new ProgramRepository(pool);

    // Сервисы получают репозитории (не пул!) — не знают о PostgreSQL
    const exerciseService = new ExerciseService(exerciseRepo);
    const programService = new ProgramService(programRepo);

    // Контроллеры получают сервисы (не репозитории!) — не знают о БД
    exerciseController = new ExerciseController(exerciseService);
    programController = new ProgramController(programService);
  }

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
  // Health
  app.get('/api/v1/health', healthController.getHealth);
  app.get('/health', healthController.getHealth);

  // Root
  app.get('/', (_req, res) => {
    res.json({
      message: `Welcome to ${config.appName}`,
      version: config.version,
      environment: config.appEnv,
      health: '/api/v1/health',
    });
  });

  // ЛР7: Маршруты для упражнений (Exercise) — полный CRUD (T1)
  if (exerciseController) {
    app.post('/api/v1/exercises', exerciseController.create);
    app.get('/api/v1/exercises', exerciseController.list);
    app.get('/api/v1/exercises/:id', exerciseController.getById);
    app.put('/api/v1/exercises/:id', exerciseController.update);
    app.delete('/api/v1/exercises/:id', exerciseController.delete);
  }

  // ЛР7: Маршруты для программ (Program) — CRUD + операция publish (T2)
  if (programController) {
    app.post('/api/v1/programs', programController.create);
    app.get('/api/v1/programs', programController.list);
    app.get('/api/v1/programs/:id', programController.getById);
    app.put('/api/v1/programs/:id', programController.update);
    app.delete('/api/v1/programs/:id', programController.delete);
    // Операция изменения состояния (T2): публикация программы
    app.post('/api/v1/programs/:id/publish', programController.publish);
  }

  // ЛР7: Централизованная обработка ошибок (T6) — ВСЕГДА последним!
  // Единственное место, где доменные ошибки → HTTP-коды состояния
  app.use(centralErrorHandler);

  // 6. Запуск сервера
  const server = app.listen(config.port, () => {
    console.log('========================================================');
    console.log(`🚀 Сервис "${config.appName}" запущен`);
    console.log(`🌍 Окружение:    ${config.appEnv}`);
    console.log(`📡 Порт:         ${config.port}`);
    console.log(`🩺 Health-check: http://localhost:${config.port}/api/v1/health`);
    console.log(`💪 Exercises:    http://localhost:${config.port}/api/v1/exercises`);
    console.log(`📋 Programs:     http://localhost:${config.port}/api/v1/programs`);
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
