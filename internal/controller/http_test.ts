/**
 * HTTP-level тесты с supertest (ЛР8 + ЛР9)
 *
 * Тестируют реальное Express-приложение (createApp) на уровне HTTP
 * с заглушками (mock) репозиториев — не требуют БД.
 *
 * Запуск: npm test
 */

import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app/app.js';
import { HealthController } from './health.controller.js';
import { AuthController } from './auth.controller.js';
import { ExerciseController } from './exercise.controller.js';
import { ProgramController } from './program.controller.js';
import { HealthService } from '../service/health.service.js';
import { AuthService, JwtTokenService } from '../service/auth.service.js';
import { ExerciseService } from '../service/exercise.service.js';
import { ProgramService } from '../service/program.service.js';
import { HealthRepositoryMock } from '../repository/health.repository.js';
import type {
  IExerciseRepository,
  IProgramRepository,
  IUserRepository,
} from '../repository/repository.js';
import type { Exercise } from '../domain/exercise.js';
import type { Program } from '../domain/program.js';
import type { User } from '../domain/user.js';
import { ErrNotFound } from '../domain/errors.js';
import type { AppConfig } from '../config/config.js';

const VALID_UUID = '946e6624-40bc-4e56-abe0-5ddc60f16423';
const USER_1_ID = '11111111-1111-4111-8111-111111111111';
const USER_2_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const TEST_JWT_SECRET = 'test-jwt-secret-for-http-tests';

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
    authorId: USER_1_ID,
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
  userRepo?: Partial<IUserRepository>;
}) {
  const usersStore: User[] = [];

  const userRepo: IUserRepository = {
    create: vi.fn().mockImplementation(async (input) => {
      const user: User = {
        id: USER_1_ID,
        email: input.email,
        passwordHash: input.passwordHash,
        name: input.name,
        role: input.role,
        experience: input.experience,
        createdAt: new Date('2026-11-24T12:00:00Z'),
      };
      usersStore.push(user);
      return user;
    }),
    getById: vi.fn().mockImplementation(async (id) => {
      const found = usersStore.find((u) => u.id === id);
      if (!found) throw new ErrNotFound('User');
      return found;
    }),
    getByEmail: vi.fn().mockImplementation(async (email) => {
      const found = usersStore.find((u) => u.email === email);
      if (!found) throw new ErrNotFound('User');
      return found;
    }),
    list: vi.fn().mockResolvedValue([]),
    delete: vi.fn().mockResolvedValue(undefined),
    ...opts?.userRepo,
  };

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
    jwtSecret: TEST_JWT_SECRET,
    jwtTtlSeconds: 3600,
  };

  const tokenService = new JwtTokenService(config.jwtSecret, config.jwtTtlSeconds);
  const healthService = new HealthService(new HealthRepositoryMock('test_db'), config);
  const authService = new AuthService(userRepo, tokenService);
  const exerciseService = new ExerciseService(exerciseRepo);
  const programService = new ProgramService(programRepo);

  const app = createApp({
    appName: config.appName,
    version: config.version,
    appEnv: config.appEnv,
    healthController: new HealthController(healthService),
    authController: new AuthController(authService),
    tokenService,
    exerciseController: new ExerciseController(exerciseService),
    programController: new ProgramController(programService),
  });

  return {
    app,
    userToken: tokenService.sign(USER_1_ID, 'user'),
    otherUserToken: tokenService.sign(USER_2_ID, 'user'),
    adminToken: tokenService.sign(ADMIN_ID, 'admin'),
  };
}

describe('HTTP-level тесты (ЛР8, B8) — валидация и единый формат ошибок', () => {
  it('Т1: POST /exercises с пустым name и неверным movement_pattern → 400 VALIDATION_ERROR с details', async () => {
    const { app, adminToken } = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '', muscle_group: 'quadriceps', movement_pattern: 'flying' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toBe('request validation failed');
    expect(res.body.error.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toContain('name');
    expect(fields).toContain('movement_pattern');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('Т2: POST /programs с is_public=true и author_id=null → 400 VALIDATION_ERROR (связь двух полей)', async () => {
    const { app, userToken } = buildTestApp();
    const res = await request(app)
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Public Without Author',
        author_id: null,
        duration_weeks: 8,
        days_per_week: 4,
        is_public: true,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const authorErr = res.body.error.details?.find((d: { field: string }) => d.field === 'author_id');
    expect(authorErr).toBeDefined();
  });

  it('Т3: PUT /programs/:id с days_per_week=10 → 400 VALIDATION_ERROR', async () => {
    const { app, userToken } = buildTestApp();
    const res = await request(app)
      .put(`/api/v1/programs/${VALID_UUID}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ days_per_week: 10 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const daysErr = res.body.error.details?.find((d: { field: string }) => d.field === 'days_per_week');
    expect(daysErr).toBeDefined();
  });

  it('Т4: POST /exercises с неизвестным полем role="admin" → 400 MALFORMED_JSON', async () => {
    const { app, adminToken } = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Back Squat',
        muscle_group: 'quadriceps',
        movement_pattern: 'squat',
        equipment: 'barbell',
        role: 'admin',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
  });

  it('Т5: POST /exercises с битым JSON {"name": → 400 MALFORMED_JSON и заголовок X-Request-ID', async () => {
    const { app, adminToken } = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'application/json')
      .send('{"name":');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('Т6: POST /programs с duration_weeks="twelve" → 400 MALFORMED_JSON', async () => {
    const { app, userToken } = buildTestApp();
    const res = await request(app)
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'GZCLP',
        duration_weeks: 'twelve',
        days_per_week: 4,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
  });

  it('Т7: GET /exercises?limit=1000 → 400 VALIDATION_ERROR с полем limit', async () => {
    const { app, userToken } = buildTestApp();
    const res = await request(app)
      .get('/api/v1/exercises?limit=1000')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('Т8: GET /exercises/abc → 400 VALIDATION_ERROR с полем id', async () => {
    const { app, userToken } = buildTestApp();
    const res = await request(app)
      .get('/api/v1/exercises/abc')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('Т9: POST /programs (linear на 24 недели) → 400 INVALID_INPUT из сервисного слоя', async () => {
    const { app, userToken } = buildTestApp();
    const res = await request(app)
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        title: 'Long Linear',
        duration_weeks: 24,
        days_per_week: 4,
        progression_type: 'linear',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
    expect(res.body.error.message).toContain('16 weeks');
  });

  it('Т10: GET несуществующего ресурса и неизвестного пути → 404 NOT_FOUND', async () => {
    const { app, userToken } = buildTestApp({
      exerciseRepo: {
        getById: vi.fn().mockRejectedValue(new ErrNotFound('Exercise')),
      },
    });

    const res1 = await request(app)
      .get(`/api/v1/exercises/${VALID_UUID}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(res1.status).toBe(404);
    expect(res1.body.error.code).toBe('NOT_FOUND');

    const res2 = await request(app).get('/api/v1/nonexistent-route');
    expect(res2.status).toBe(404);
    expect(res2.body.error.code).toBe('NOT_FOUND');
  });

  it('Т11: POST /programs/:id/publish уже опубликованной программы → 409 CONFLICT', async () => {
    const { app, userToken } = buildTestApp({
      programRepo: {
        getById: vi.fn().mockResolvedValue(makeProgram({ isPublic: true })),
      },
    });

    const res = await request(app)
      .post(`/api/v1/programs/${VALID_UUID}/publish`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('Т12: падение БД → 500 INTERNAL_ERROR без деталей БД, requestId в ответе и в журнале', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app, userToken } = buildTestApp({
      exerciseRepo: {
        list: vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED 172.18.0.2:5432 SELECT * FROM exercises')),
      },
    });

    try {
      const res = await request(app)
        .get('/api/v1/exercises')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toBe('Internal server error');
      expect(res.body.error.details).toBeUndefined();

      const reqId = res.headers['x-request-id'];
      expect(reqId).toBeDefined();
      expect(res.body.error.requestId).toBe(reqId);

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

  it('Т13: успешный POST /exercises (от имени admin) → 201 Created, Location и X-Request-ID', async () => {
    const { app, adminToken } = buildTestApp();
    const res = await request(app)
      .post('/api/v1/exercises')
      .set('Authorization', `Bearer ${adminToken}`)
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

describe('HTTP-level тесты безопасности (ЛР9, А8) — JWT, RBAC и Ownership', () => {
  it('Б1: успешные регистрация (201, без password/password_hash) и вход (200, JWT)', async () => {
    const { app } = buildTestApp();

    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'athlete@example.com', password: 'StrongPassword123', name: 'Alex' });

    expect(regRes.status).toBe(201);
    expect(regRes.body.email).toBe('athlete@example.com');
    expect(regRes.body.role).toBe('user');
    expect(regRes.body.password).toBeUndefined();
    expect(regRes.body.password_hash).toBeUndefined();

    // Повторная регистрация → 409 CONFLICT
    const dupRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'athlete@example.com', password: 'StrongPassword123' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');

    // Неверный пароль → 401 UNAUTHORIZED с общим сообщением
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'athlete@example.com', password: 'WrongPassword!' });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('UNAUTHORIZED');
    expect(badLogin.body.error.message).toBe('invalid email or password');

    // Успешный вход → 200 и JWT
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'athlete@example.com', password: 'StrongPassword123' });
    expect(loginRes.status).toBe(200);
    expect(typeof loginRes.body.accessToken).toBe('string');
    expect(loginRes.body.tokenType).toBe('Bearer');
    expect(loginRes.body.expiresIn).toBe(3600);
  });

  it('Б2: доступ к защищённым эндпоинтам без токена или с битым токеном → 401 UNAUTHORIZED', async () => {
    const { app } = buildTestApp();

    const noToken = await request(app).get('/api/v1/programs');
    expect(noToken.status).toBe(401);
    expect(noToken.body.error.code).toBe('UNAUTHORIZED');

    const badToken = await request(app)
      .get('/api/v1/exercises')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);
    expect(badToken.body.error.code).toBe('UNAUTHORIZED');

    // Публичный /health доступен без токена
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
  });

  it('Б3 (RBAC): вызов административного POST /exercises обычным user → 403 FORBIDDEN', async () => {
    const { app, userToken } = buildTestApp();

    const res = await request(app)
      .post('/api/v1/exercises')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        name: 'Overhead Press',
        muscle_group: 'shoulders',
        movement_pattern: 'ohp',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('Б4 (Ownership): попытка доступа/удаления чужой программы → 403 FORBIDDEN (admin разрешено)', async () => {
    const { app, otherUserToken, adminToken } = buildTestApp({
      programRepo: {
        getById: vi.fn().mockResolvedValue(makeProgram({ authorId: USER_1_ID, isPublic: false })),
      },
    });

    const getRes = await request(app)
      .get(`/api/v1/programs/${VALID_UUID}`)
      .set('Authorization', `Bearer ${otherUserToken}`);
    expect(getRes.status).toBe(403);
    expect(getRes.body.error.code).toBe('FORBIDDEN');

    const delRes = await request(app)
      .delete(`/api/v1/programs/${VALID_UUID}`)
      .set('Authorization', `Bearer ${otherUserToken}`);
    expect(delRes.status).toBe(403);
    expect(delRes.body.error.code).toBe('FORBIDDEN');

    const adminDel = await request(app)
      .delete(`/api/v1/programs/${VALID_UUID}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminDel.status).toBe(204);
  });
});
