import express, { type Express } from 'express';
import cors from 'cors';
import type { HealthController } from '../controller/health.controller.js';
import type { AuthController } from '../controller/auth.controller.js';
import type { ExerciseController } from '../controller/exercise.controller.js';
import type { ProgramController } from '../controller/program.controller.js';
import type { ITokenService } from '../service/auth.service.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import { accessLogMiddleware } from '../middleware/access-log.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { centralErrorHandler } from '../middleware/error.middleware.js';
import { ListQuerySchema, UuidParamSchema } from '../dto/common.dto.js';
import { RegisterSchema, LoginSchema } from '../dto/auth.dto.js';
import { CreateExerciseSchema, UpdateExerciseSchema } from '../dto/exercise.dto.js';
import { CreateProgramSchema, UpdateProgramSchema } from '../dto/program.dto.js';
import { ErrNotFound } from '../domain/errors.js';

export interface AppDependencies {
  appName: string;
  version: string;
  appEnv: string;
  healthController: HealthController;
  authController: AuthController | null;
  tokenService: ITokenService | null;
  exerciseController: ExerciseController | null;
  programController: ProgramController | null;
}

/**
 * Создаёт и настраивает Express-приложение (ЛР7–ЛР9).
 *
 * Порядок middleware:
 *  1. cors
 *  2. requestIdMiddleware — ДО express.json() и маршрутов
 *  3. express.json() — при невалидном JSON передаёт SyntaxError в centralErrorHandler
 *  4. публичные маршруты (/health, /auth/register, /auth/login)
 *  5. защищённые маршруты с requireAuth (+ requireRole для администрирования) и validate()
 *  6. обработчик 404 для неизвестных путей
 *  7. centralErrorHandler — ПОСЛЕДНИМ
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.use(cors());

  app.use(requestIdMiddleware);
  app.use(accessLogMiddleware);
  app.use(express.json());

  // Публичные системные маршруты (А5)
  app.get('/api/v1/health', deps.healthController.getHealth);
  app.get('/health', deps.healthController.getHealth);

  app.get('/', (_req, res) => {
    res.json({
      message: `Welcome to ${deps.appName}`,
      version: deps.version,
      environment: deps.appEnv,
      health: '/api/v1/health',
    });
  });

  // Публичные маршруты аутентификации (А2, А3, А5)
  if (deps.authController) {
    app.post(
      '/api/v1/auth/register',
      validate(RegisterSchema, 'body'),
      deps.authController.register,
    );
    app.post(
      '/api/v1/auth/login',
      validate(LoginSchema, 'body'),
      deps.authController.login,
    );
  }

  const auth = deps.tokenService ? requireAuth(deps.tokenService) : null;

  // Exercise — справочник упражнений: чтение всем авторизованным, изменение только admin (А5, А6)
  if (deps.exerciseController && auth) {
    app.post(
      '/api/v1/exercises',
      auth,
      requireRole('admin'),
      validate(CreateExerciseSchema, 'body'),
      deps.exerciseController.create,
    );
    app.get(
      '/api/v1/exercises',
      auth,
      validate(ListQuerySchema, 'query'),
      deps.exerciseController.list,
    );
    app.get(
      '/api/v1/exercises/:id',
      auth,
      validate(UuidParamSchema, 'params'),
      deps.exerciseController.getById,
    );
    app.put(
      '/api/v1/exercises/:id',
      auth,
      requireRole('admin'),
      validate(UuidParamSchema, 'params'),
      validate(UpdateExerciseSchema, 'body'),
      deps.exerciseController.update,
    );
    app.delete(
      '/api/v1/exercises/:id',
      auth,
      requireRole('admin'),
      validate(UuidParamSchema, 'params'),
      deps.exerciseController.delete,
    );
  }

  // Program — пользовательские программы: требуется JWT; владение ресурсом проверяется в сервисе (А5, А7)
  if (deps.programController && auth) {
    app.post(
      '/api/v1/programs',
      auth,
      validate(CreateProgramSchema, 'body'),
      deps.programController.create,
    );
    app.get(
      '/api/v1/programs',
      auth,
      validate(ListQuerySchema, 'query'),
      deps.programController.list,
    );
    app.get(
      '/api/v1/programs/:id',
      auth,
      validate(UuidParamSchema, 'params'),
      deps.programController.getById,
    );
    app.put(
      '/api/v1/programs/:id',
      auth,
      validate(UuidParamSchema, 'params'),
      validate(UpdateProgramSchema, 'body'),
      deps.programController.update,
    );
    app.delete(
      '/api/v1/programs/:id',
      auth,
      validate(UuidParamSchema, 'params'),
      deps.programController.delete,
    );
    app.post(
      '/api/v1/programs/:id/publish',
      auth,
      validate(UuidParamSchema, 'params'),
      deps.programController.publish,
    );
  }

  // Неизвестный путь → NOT_FOUND через централизованный обработчик
  app.use((req, _res, next) => {
    next(new ErrNotFound(`Route ${req.method} ${req.path}`));
  });

  app.use(centralErrorHandler);

  return app;
}
