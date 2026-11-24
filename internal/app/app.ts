import express, { type Express } from 'express';
import cors from 'cors';
import type { HealthController } from '../controller/health.controller.js';
import type { ExerciseController } from '../controller/exercise.controller.js';
import type { ProgramController } from '../controller/program.controller.js';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { centralErrorHandler } from '../middleware/error.middleware.js';
import { ListQuerySchema, UuidParamSchema } from '../dto/common.dto.js';
import { CreateExerciseSchema, UpdateExerciseSchema } from '../dto/exercise.dto.js';
import { CreateProgramSchema, UpdateProgramSchema } from '../dto/program.dto.js';
import { ErrNotFound } from '../domain/errors.js';

export interface AppDependencies {
  appName: string;
  version: string;
  appEnv: string;
  healthController: HealthController;
  exerciseController: ExerciseController | null;
  programController: ProgramController | null;
}

/**
 * Создаёт и настраивает Express-приложение (ЛР7 + ЛР8).
 * Вынесено из main/bootstrap, чтобы HTTP-тесты (supertest) тестировали
 * реальные маршруты, middleware, DTO-валидацию и обработчик ошибок без БД.
 *
 * Порядок middleware:
 *  1. cors
 *  2. requestIdMiddleware — ДО express.json() и маршрутов (B7)
 *  3. express.json() — при невалидном JSON передаёт SyntaxError в centralErrorHandler (B4)
 *  4. маршруты с validate() (B1-B4)
 *  5. обработчик 404 для неизвестных путей (Таблица 3 ЛР8)
 *  6. centralErrorHandler — ПОСЛЕДНИМ (B5-B7)
 */
export function createApp(deps: AppDependencies): Express {
  const app = express();
  app.use(cors());

  // B7: requestId middleware до express.json() и всех маршрутов
  app.use(requestIdMiddleware);

  // B4: express.json() передаёт SyntaxError при некорректном JSON в centralErrorHandler
  app.use(express.json());

  // Health & Root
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

  // Exercise — полный CRUD с декларативной валидацией (B1-B4)
  if (deps.exerciseController) {
    app.post(
      '/api/v1/exercises',
      validate(CreateExerciseSchema, 'body'),
      deps.exerciseController.create,
    );
    app.get(
      '/api/v1/exercises',
      validate(ListQuerySchema, 'query'),
      deps.exerciseController.list,
    );
    app.get(
      '/api/v1/exercises/:id',
      validate(UuidParamSchema, 'params'),
      deps.exerciseController.getById,
    );
    app.put(
      '/api/v1/exercises/:id',
      validate(UuidParamSchema, 'params'),
      validate(UpdateExerciseSchema, 'body'),
      deps.exerciseController.update,
    );
    app.delete(
      '/api/v1/exercises/:id',
      validate(UuidParamSchema, 'params'),
      deps.exerciseController.delete,
    );
  }

  // Program — CRUD + publish с декларативной валидацией (B1-B4)
  if (deps.programController) {
    app.post(
      '/api/v1/programs',
      validate(CreateProgramSchema, 'body'),
      deps.programController.create,
    );
    app.get(
      '/api/v1/programs',
      validate(ListQuerySchema, 'query'),
      deps.programController.list,
    );
    app.get(
      '/api/v1/programs/:id',
      validate(UuidParamSchema, 'params'),
      deps.programController.getById,
    );
    app.put(
      '/api/v1/programs/:id',
      validate(UuidParamSchema, 'params'),
      validate(UpdateProgramSchema, 'body'),
      deps.programController.update,
    );
    app.delete(
      '/api/v1/programs/:id',
      validate(UuidParamSchema, 'params'),
      deps.programController.delete,
    );
    app.post(
      '/api/v1/programs/:id/publish',
      validate(UuidParamSchema, 'params'),
      deps.programController.publish,
    );
  }

  // Неизвестный путь → NOT_FOUND через централизованный обработчик (Таблица 3 ЛР8)
  app.use((req, _res, next) => {
    next(new ErrNotFound(`Route ${req.method} ${req.path}`));
  });

  // B5-B7: Единственный централизованный обработчик ошибок — ВСЕГДА последним
  app.use(centralErrorHandler);

  return app;
}
