import { Pool } from 'pg';
import { loadConfig } from '../../internal/config/config.js';
import {
  HealthRepositoryPostgres,
  HealthRepositoryMock,
} from '../../internal/repository/health.repository.js';
import { HealthService } from '../../internal/service/health.service.js';
import { HealthController } from '../../internal/controller/health.controller.js';
import { UserRepository } from '../../internal/repository/postgres/user_repo.js';
import { ExerciseRepository } from '../../internal/repository/postgres/exercise_repo.js';
import { ProgramRepository } from '../../internal/repository/postgres/program_repo.js';
import { AuthService, JwtTokenService } from '../../internal/service/auth.service.js';
import { ExerciseService } from '../../internal/service/exercise.service.js';
import { ProgramService } from '../../internal/service/program.service.js';
import { AuthController } from '../../internal/controller/auth.controller.js';
import { ExerciseController } from '../../internal/controller/exercise.controller.js';
import { ProgramController } from '../../internal/controller/program.controller.js';
import { createApp } from '../../internal/app/app.js';

/**
 * Composition Root / Bootstrap (ЛР7–ЛР9)
 * Отвечает за инициализацию конфигурации, пула БД, слоёв (DI) и запуск HTTP-сервера.
 */
async function bootstrap(): Promise<void> {
  const config = loadConfig();

  let pool: Pool | null = null;
  let healthRepository;

  if (config.db.host && config.db.password) {
    try {
      pool = new Pool({
        connectionString: config.db.connectionString,
        max: config.db.maxConns,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 3_000,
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

  // Dependency Injection: Repository → Service → Controller
  const healthService = new HealthService(healthRepository, config);
  const healthController = new HealthController(healthService);

  const tokenService = new JwtTokenService(config.jwtSecret, config.jwtTtlSeconds);

  let authController: AuthController | null = null;
  let exerciseController: ExerciseController | null = null;
  let programController: ProgramController | null = null;

  if (pool) {
    const userRepo = new UserRepository(pool);
    const exerciseRepo = new ExerciseRepository(pool);
    const programRepo = new ProgramRepository(pool);

    const authService = new AuthService(userRepo, tokenService);
    const exerciseService = new ExerciseService(exerciseRepo);
    const programService = new ProgramService(programRepo);

    authController = new AuthController(authService);
    exerciseController = new ExerciseController(exerciseService);
    programController = new ProgramController(programService);
  }

  const app = createApp({
    appName: config.appName,
    version: config.version,
    appEnv: config.appEnv,
    healthController,
    authController,
    tokenService,
    exerciseController,
    programController,
  });

  const server = app.listen(config.port, () => {
    console.log('========================================================');
    console.log(`🚀 Сервис "${config.appName}" запущен`);
    console.log(`🌍 Окружение:    ${config.appEnv}`);
    console.log(`📡 Порт:         ${config.port}`);
    console.log(`🩺 Health-check: http://localhost:${config.port}/api/v1/health`);
    console.log(`🔐 Auth:         http://localhost:${config.port}/api/v1/auth/{register,login}`);
    console.log(`💪 Exercises:    http://localhost:${config.port}/api/v1/exercises`);
    console.log(`📋 Programs:     http://localhost:${config.port}/api/v1/programs`);
    console.log('========================================================');
  });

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
