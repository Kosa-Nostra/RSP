/**
 * HTTP-level тесты с supertest (ЛР8, B8)
 *
 * Тестируют реальное Express-приложение (createApp) на уровне HTTP
 * с заглушками (mock) репозиториев — не требуют БД.
 *
 * Запуск: npm test
 *
 * Покрытые сценарии (≥4, как требует B8):
 *  Т1: POST /exercises с невалидными данными → 400 VALIDATION_ERROR с details (все ошибочные поля)
 *  Т2: POST /programs с нарушением связи двух полей (B2: is_public=true без author_id) → 400 VALIDATION_ERROR
 *  Т3: PUT /programs/:id с невалидным полем → 400 VALIDATION_ERROR (B1)
 *  Т4: POST /exercises с неизвестным полем ("role":"admin") → 400 MALFORMED_JSON (B4)
 *  Т5: POST /exercises с синтаксически неверным JSON → 400 MALFORMED_JSON + X-Request-ID (B4, B7)
 *  Т6: POST /programs с неверным типом поля (duration_weeks: "abc") → 400 MALFORMED_JSON
 *  Т7: GET /exercises?limit=1000 → 400 VALIDATION_ERROR (поле limit) (B3)
 *  Т8: GET /exercises/abc → 400 VALIDATION_ERROR (поле id) (B3)
 *  Т9: POST /programs с нарушением бизнес-правила (BR-P5: linear > 16 недель) → 400 INVALID_INPUT
 *  Т10: GET несуществующего ресурса и неизвестного пути → 404 NOT_FOUND
 *  Т11: Конфликт состояния (повторный publish) → 409 CONFLICT
 *  Т12: Ошибка БД (500) → общее сообщение без SQL/стека, requestId в заголовке, теле и журнале (B7)
 *  Т13: Успешный POST /exercises → 201 Created, Location и X-Request-ID
 */

import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app/app.js';
import { HealthController } from './health.controller.js';
import { ExerciseController } from './exercise.controller.js';
import { ProgramController } from './program.controller.js';
import { HealthService } from '../service/health.service.js';
import { ExerciseService } from '../service/exercise.service.js';
import { ProgramService } from '../service/program.service.js';
import { HealthRepositoryMock } from '../repository/health.repository.js';
import type { IExerciseRepository, IProgramRepository } from '../repository/repository.js';
import type { Exercise } from '../domain/exercise.js';
import type { Program } from '../domain/program.js';
import { ErrNotFound } from '../domain/errors.js';
import type { AppConfig } from '../config/config.js';

const VALID_UUID = '946e6624-40bc-4e56-abe0-5ddc60f16423';

function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: VALID_UUID,
    name: 'Back Squat',
    muscleGroup: 'quadriceps',
    movementPattern: 'squat',
    equipment: 'barbell',
    createdAt: new Date('2026-11-24T12:00:00Z'),
    ...overrides,
  };
}

function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: VALID_UUID,
    title: 'GZCLP 4-Day',
    authorId: null,
    durationWeeks: 12,
    daysPerWeek: 4,
    progressionType: 'linear',
    isPublic: false,
    createdAt: new Date('2026-11-24T12:00:00Z'),
    ...overrides,
  };
}

function buildTestApp(opts?: {
  exerciseRepo?: Partial<IExerciseRepository>;
  programRepo?: Partial<IProgramRepository>;
}) {
  const exerciseRepo: IExerciseRepository = {
    create: vi.fn().mockResolvedValue(makeExercise()),
    getById: vi.fn().mockResolvedValue(makeExercise()),
    list: vi.fn().mockResolvedValue([makeExercise()]),
    update: vi.fn().mockResolvedValue(makeExercise()),
    delete: vi.fn().mockResolvedValue(undefined),
    ...opts?.exerciseRepo,
  };

  const programRepo: IProgramRepository = {
    create: vi.fn().mockResolvedValue(makeProgram()),
    getById: vi.fn().mockResolvedValue(makeProgram()),
    list: vi.fn().mockResolvedValue([makeProgram()]),
    update: vi.fn().mockResolvedValue(makeProgram({ isPublic: true })),
    delete: vi.fn().mockResolvedValue(undefined),
    ...opts?.programRepo,
  };

  const config: AppConfig = {
    appName: 'Test API',
    appEnv: 'test',
    port: 0,
    version: '1.0.0',
    db: {
      host: 'localhost',
      port: 5432,
      name: 'test_db',
      user: 'user',
      password: '',
      maxConns: 5,
      connectionString: 'postgres://localhost/test_db',
    },
    jwtSecret: 'test-secret',
  };

  const healthService = new HealthService(new HealthRepositoryMock('test_db'), config);
  const exerciseService = new ExerciseService(exerciseRepo);
  const programService = new ProgramService(programRepo);

  return createApp({
    appName: config.appName,
    version: config.version,
    appEnv: config.appEnv,
    healthController: new HealthController(healthService),
    exerciseController: new ExerciseController(exerciseService),
    programController: new ProgramController(programService),
  });
}

describe('HTTP-level тесты (ЛР8, B8) — реальный роутер с mock-репозиториями', () => {
  // --- Т1: Ошибка валидации DTO (несколько полей сразу + проверка details) ---
  it('Т1: POST /exercises с пустым name и неверным movement_pattern → 400 VALIDATION_ERROR с details', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .send({ name: '', muscle_group: 'quadriceps', movement_pattern: 'flying' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('request validation failed');
    expect(res.body.error.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    expect(Array.isArray(res.body.error.details)).toBe(true);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toContain('name');
    expect(fields).toContain('movement_pattern');

    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  // --- Т2: Проверка связи двух полей (B2) ---
  it('Т2: POST /programs с is_public=true без author_id → 400 VALIDATION_ERROR (связь двух полей)', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/programs')
      .send({
        title: 'Public Without Author',
        duration_weeks: 8,
        days_per_week: 4,
        is_public: true,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const authorErr = res.body.error.details?.find((d: { field: string }) => d.field === 'author_id');
    expect(authorErr).toBeDefined();
    expect(authorErr.issue).toContain('author_id');
  });

  // --- Т3: Валидация PUT DTO (B1) ---
  it('Т3: PUT /programs/:id с days_per_week=10 → 400 VALIDATION_ERROR', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .put(`/api/v1/programs/${VALID_UUID}`)
      .send({ days_per_week: 10 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const daysErr = res.body.error.details?.find((d: { field: string }) => d.field === 'days_per_week');
    expect(daysErr).toBeDefined();
  });

  // --- Т4: Неизвестное поле в JSON (B4, защита от массового присваивания) ---
  it('Т4: POST /exercises с неизвестным полем role="admin" → 400 MALFORMED_JSON', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .send({
        name: 'Back Squat',
        muscle_group: 'quadriceps',
        movement_pattern: 'squat',
        equipment: 'barbell',
        role: 'admin',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
    const roleErr = res.body.error.details?.find((d: { field: string }) => d.field === 'role');
    expect(roleErr).toBeDefined();
    expect(res.headers['x-request-id']).toBe(res.body.error.requestId);
  });

  // --- Т5: Синтаксически неверный JSON (B4, B7) ---
  it('Т5: POST /exercises с битым JSON {"name": → 400 MALFORMED_JSON и заголовок X-Request-ID', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .set('Content-Type', 'application/json')
      .send('{"name":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  // --- Т6: Неверный тип значения в JSON (Таблица 3) ---
  it('Т6: POST /programs с duration_weeks="twelve" → 400 MALFORMED_JSON', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/programs')
      .send({
        title: 'GZCLP',
        duration_weeks: 'twelve',
        days_per_week: 4,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
    const durErr = res.body.error.details?.find((d: { field: string }) => d.field === 'duration_weeks');
    expect(durErr).toBeDefined();
  });

  // --- Т7: Ошибка query-параметра limit=1000 (B3) ---
  it('Т7: GET /exercises?limit=1000 → 400 VALIDATION_ERROR с полем limit', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/exercises?limit=1000');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const limitErr = res.body.error.details?.find((d: { field: string }) => d.field === 'limit');
    expect(limitErr).toBeDefined();
    expect(limitErr.issue).toContain('100');
  });

  // --- Т8: Ошибка параметра пути id=abc (B3) ---
  it('Т8: GET /exercises/abc → 400 VALIDATION_ERROR с полем id', async () => {
    const app = buildTestApp();
    const res = await request(app).get('/api/v1/exercises/abc');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const idErr = res.body.error.details?.find((d: { field: string }) => d.field === 'id');
    expect(idErr).toBeDefined();
  });

  // --- Т9: Нарушение бизнес-правила в сервисе (П7) ---
  it('Т9: POST /programs (linear на 24 недели) → 400 INVALID_INPUT из сервисного слоя', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/programs')
      .send({
        title: 'Long Linear',
        duration_weeks: 24,
        days_per_week: 4,
        progression_type: 'linear',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
    expect(res.body.error.message).toContain('16 weeks');
    expect(res.headers['x-request-id']).toBe(res.body.error.requestId);
  });

  // --- Т10: 404 Not Found (ресурс не найден и неизвестный путь) ---
  it('Т10: GET несуществующего ресурса и неизвестного пути → 404 NOT_FOUND', async () => {
    const app = buildTestApp({
      exerciseRepo: {
        getById: vi.fn().mockRejectedValue(new ErrNotFound('Exercise')),
      },
    });

    const res1 = await request(app).get(`/api/v1/exercises/${VALID_UUID}`);
    expect(res1.status).toBe(404);
    expect(res1.body.error.code).toBe('NOT_FOUND');
    expect(res1.body.error.details).toBeUndefined();
    expect(res1.headers['x-request-id']).toBe(res1.body.error.requestId);

    const res2 = await request(app).get('/api/v1/nonexistent-route');
    expect(res2.status).toBe(404);
    expect(res2.body.error.code).toBe('NOT_FOUND');
    expect(res2.headers['x-request-id']).toBe(res2.body.error.requestId);
  });

  // --- Т11: 409 Conflict при повторном publish ---
  it('Т11: POST /programs/:id/publish уже опубликованной программы → 409 CONFLICT', async () => {
    const app = buildTestApp({
      programRepo: {
        getById: vi.fn().mockResolvedValue(makeProgram({ isPublic: true })),
      },
    });

    const res = await request(app).post(`/api/v1/programs/${VALID_UUID}/publish`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(res.headers['x-request-id']).toBe(res.body.error.requestId);
  });

  // --- Т12: 500 без раскрытия деталей, requestId в заголовке, теле и журнале (B7) ---
  it('Т12: падение БД → 500 INTERNAL_ERROR без деталей БД, requestId в ответе и в журнале', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = buildTestApp({
      exerciseRepo: {
        list: vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED 172.18.0.2:5432 SELECT * FROM exercises')),
      },
    });

    try {
      const res = await request(app).get('/api/v1/exercises');

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toBe('Internal server error');
      expect(res.body.error.message).not.toContain('ECONNREFUSED');
      expect(res.body.error.message).not.toContain('SELECT');
      expect(res.body.error.details).toBeUndefined();

      const reqId = res.headers['x-request-id'];
      expect(reqId).toBeDefined();
      expect(res.body.error.requestId).toBe(reqId);

      // Проверяем, что в журнал записаны и requestId, и полный текст ошибки
      expect(errorSpy).toHaveBeenCalled();
      const logPrefix = String(errorSpy.mock.calls[0]?.[0] ?? '');
      const logMeta = errorSpy.mock.calls[0]?.[1] as { message?: string; stack?: string } | undefined;
      expect(logPrefix).toContain(reqId);
      expect(logMeta?.message).toContain('ECONNREFUSED');
      expect(logMeta?.stack).toBeDefined();
    } finally {
      errorSpy.mockRestore();
    }
  });

  // --- Т13: Успешный ответ тоже содержит X-Request-ID и Location при создании ---
  it('Т13: успешный POST /exercises → 201 Created, Location и X-Request-ID', async () => {
    const app = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .set('X-Request-ID', 'custom-trace-id-42')
      .send({
        name: 'Back Squat',
        muscle_group: 'quadriceps',
        movement_pattern: 'squat',
      });

    expect(res.status).toBe(201);
    expect(res.headers['location']).toBe(`/api/v1/exercises/${VALID_UUID}`);
    expect(res.headers['x-request-id']).toBe('custom-trace-id-42');
    expect(res.body.id).toBe(VALID_UUID);
  });
});
