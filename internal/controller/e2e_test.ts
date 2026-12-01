/**
 * Сквозной интеграционный (End-to-End) тест основного бизнес-сценария,
 * диагностического /health и структурированного журналирования (ЛР10, Ф1, Ф2, Ф4, Ф8).
 *
 * Использует полноценный Express-конвейер (createApp) с состоятельными
 * in-memory реализациями репозиториев — запускается одной командой `npm test`.
 */

import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { v4 as uuidv4 } from 'uuid';
import { createApp } from '../app/app.js';
import { HealthController } from './health.controller.js';
import { AuthController } from './auth.controller.js';
import { ExerciseController } from './exercise.controller.js';
import { ProgramController } from './program.controller.js';
import { HealthService } from '../service/health.service.js';
import { AuthService, JwtTokenService } from '../service/auth.service.js';
import { ExerciseService } from '../service/exercise.service.js';
import { ProgramService } from '../service/program.service.js';
import type { IHealthRepository, DatabaseHealth } from '../repository/health.repository.js';
import type {
  IUserRepository,
  IExerciseRepository,
  IProgramRepository,
  ListOptions,
} from '../repository/repository.js';
import type { User, CreateUserInput } from '../domain/user.js';
import type { Exercise, CreateExerciseInput } from '../domain/exercise.js';
import type { Program, CreateProgramInput } from '../domain/program.js';
import { ErrAlreadyExists, ErrNotFound } from '../domain/errors.js';
import type { AppConfig } from '../config/config.js';

function createStatefulTestApp(opts?: { dbUp?: boolean }) {
  const users = new Map<string, User>();
  const exercises = new Map<string, Exercise>();
  const programs = new Map<string, Program>();

  const userRepo: IUserRepository = {
    async create(input: CreateUserInput): Promise<User> {
      for (const existing of users.values()) {
        if (existing.email === input.email) throw new ErrAlreadyExists('User');
      }
      const user: User = {
        id: uuidv4(),
        email: input.email,
        passwordHash: input.passwordHash,
        name: input.name,
        role: input.role,
        experience: input.experience,
        createdAt: new Date(),
      };
      users.set(user.id, user);
      return user;
    },
    async getById(id: string): Promise<User> {
      const u = users.get(id);
      if (!u) throw new ErrNotFound('User');
      return u;
    },
    async getByEmail(email: string): Promise<User> {
      for (const u of users.values()) {
        if (u.email === email) return u;
      }
      throw new ErrNotFound('User');
    },
    async list({ limit, offset }: ListOptions): Promise<User[]> {
      return [...users.values()].slice(offset, offset + limit);
    },
    async delete(id: string): Promise<void> {
      if (!users.delete(id)) throw new ErrNotFound('User');
    },
  };

  const exerciseRepo: IExerciseRepository = {
    async create(input: CreateExerciseInput): Promise<Exercise> {
      for (const existing of exercises.values()) {
        if (existing.name === input.name) throw new ErrAlreadyExists('Exercise');
      }
      const ex: Exercise = { id: uuidv4(), ...input, createdAt: new Date() };
      exercises.set(ex.id, ex);
      return ex;
    },
    async getById(id: string): Promise<Exercise> {
      const ex = exercises.get(id);
      if (!ex) throw new ErrNotFound('Exercise');
      return ex;
    },
    async list({ limit, offset }: ListOptions): Promise<Exercise[]> {
      return [...exercises.values()].slice(offset, offset + limit);
    },
    async update(id: string, input: Partial<CreateExerciseInput>): Promise<Exercise> {
      const cur = exercises.get(id);
      if (!cur) throw new ErrNotFound('Exercise');
      const updated = { ...cur, ...input };
      exercises.set(id, updated);
      return updated;
    },
    async delete(id: string): Promise<void> {
      if (!exercises.delete(id)) throw new ErrNotFound('Exercise');
    },
  };

  const programRepo: IProgramRepository = {
    async create(input: CreateProgramInput): Promise<Program> {
      const p: Program = { id: uuidv4(), ...input, createdAt: new Date() };
      programs.set(p.id, p);
      return p;
    },
    async getById(id: string): Promise<Program> {
      const p = programs.get(id);
      if (!p) throw new ErrNotFound('Program');
      return p;
    },
    async list({ limit, offset, visibleToUserId }: ListOptions): Promise<Program[]> {
      const all = [...programs.values()];
      const filtered = visibleToUserId
        ? all.filter((p) => p.isPublic || p.authorId === visibleToUserId)
        : all;
      return filtered.slice(offset, offset + limit);
    },
    async update(id: string, input: Partial<CreateProgramInput>): Promise<Program> {
      const cur = programs.get(id);
      if (!cur) throw new ErrNotFound('Program');
      const updated = { ...cur, ...input };
      programs.set(id, updated);
      return updated;
    },
    async delete(id: string): Promise<void> {
      if (!programs.delete(id)) throw new ErrNotFound('Program');
    },
  };

  const dbUp = opts?.dbUp ?? true;
  const healthRepo: IHealthRepository = {
    async checkDatabaseHealth(): Promise<DatabaseHealth> {
      return {
        status: dbUp ? 'up' : 'down',
        latencyMs: 1.2,
        database: 'strength_planner_db',
      };
    },
  };

  const config: AppConfig = {
    appName: 'E2E Strength Planner API',
    appEnv: 'test',
    port: 0,
    version: '1.0.0',
    db: {
      host: 'localhost',
      port: 5432,
      name: 'strength_planner_db',
      user: 'app_user',
      password: '',
      maxConns: 5,
      connectionString: 'postgres://localhost/strength_planner_db',
    },
    jwtSecret: 'e2e-test-secret-key',
    jwtTtlSeconds: 3600,
  };

  const tokenService = new JwtTokenService(config.jwtSecret, config.jwtTtlSeconds);
  const app = createApp({
    appName: config.appName,
    version: config.version,
    appEnv: config.appEnv,
    healthController: new HealthController(new HealthService(healthRepo, config)),
    authController: new AuthController(new AuthService(userRepo, tokenService)),
    tokenService,
    exerciseController: new ExerciseController(new ExerciseService(exerciseRepo)),
    programController: new ProgramController(new ProgramService(programRepo)),
  });

  return { app };
}

describe('E2E сценарий и наблюдаемость (ЛР10)', () => {
  it('Ф4: полный жизненный цикл (регистрация → вход → создание → чтение → бизнес-конфликт → удаление)', async () => {
    const { app } = createStatefulTestApp();
    const email = `e2e_${Date.now()}@example.com`;
    const password = 'StrongPassword123';

    // 1. Регистрация
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password, name: 'E2E Athlete' });
    expect(regRes.status).toBe(201);
    expect(regRes.body.role).toBe('user');

    // 2. Вход и получение токена
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.accessToken as string;
    expect(token).toBeTruthy();

    // 3. Создание тренировочной программы (черновик)
    const createRes = await request(app)
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'E2E Strength Block',
        duration_weeks: 12,
        days_per_week: 4,
        progression_type: 'linear',
      });
    expect(createRes.status).toBe(201);
    const programId = createRes.body.id as string;
    expect(createRes.headers['location']).toBe(`/api/v1/programs/${programId}`);

    // 4. Получение списка и карточки программы
    const listRes = await request(app)
      .get('/api/v1/programs')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.some((p: { id: string }) => p.id === programId)).toBe(true);

    const cardRes = await request(app)
      .get(`/api/v1/programs/${programId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(cardRes.status).toBe(200);
    expect(cardRes.body.title).toBe('E2E Strength Block');

    // 5. Проверка бизнес-правила и конфликта состояния:
    // 5а) linear > 16 недель → 400 INVALID_INPUT
    const invalidRuleRes = await request(app)
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Invalid Linear',
        duration_weeks: 24,
        days_per_week: 4,
        progression_type: 'linear',
      });
    expect(invalidRuleRes.status).toBe(400);
    expect(invalidRuleRes.body.error.code).toBe('INVALID_INPUT');

    // 5б) Публикация → 200, повторная публикация → 409 CONFLICT, удаление опубликованной → 409 CONFLICT
    const pub1 = await request(app)
      .post(`/api/v1/programs/${programId}/publish`)
      .set('Authorization', `Bearer ${token}`);
    expect(pub1.status).toBe(200);
    expect(pub1.body.is_public).toBe(true);

    const pub2 = await request(app)
      .post(`/api/v1/programs/${programId}/publish`)
      .set('Authorization', `Bearer ${token}`);
    expect(pub2.status).toBe(409);
    expect(pub2.body.error.code).toBe('CONFLICT');

    const delPublished = await request(app)
      .delete(`/api/v1/programs/${programId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delPublished.status).toBe(409);

    // 6. Создание второй (черновой) программы и её удаление → 204, затем 404
    const draftRes = await request(app)
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Draft For Delete',
        duration_weeks: 6,
        days_per_week: 3,
      });
    expect(draftRes.status).toBe(201);
    const draftId = draftRes.body.id as string;

    const delDraft = await request(app)
      .delete(`/api/v1/programs/${draftId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delDraft.status).toBe(204);

    const afterDelete = await request(app)
      .get(`/api/v1/programs/${draftId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(afterDelete.status).toBe(404);
  });

  it('Ф1: диагностический GET /api/v1/health возвращает 200 UP при работающей БД и 503 DOWN при падении БД', async () => {
    const upApp = createStatefulTestApp({ dbUp: true }).app;
    const upRes = await request(upApp).get('/api/v1/health');
    expect(upRes.status).toBe(200);
    expect(upRes.body.status).toBe('UP');
    expect(upRes.body.db).toBe('UP');

    const downApp = createStatefulTestApp({ dbUp: false }).app;
    const downRes = await request(downApp).get('/api/v1/health');
    expect(downRes.status).toBe(503);
    expect(downRes.body.status).toBe('DOWN');
    expect(downRes.body.db).toBe('DOWN');
  });

  it('Ф2: accessLogMiddleware пишет структурированный JSON-лог без утечки Authorization и паролей', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const { app } = createStatefulTestApp();

    try {
      const secretPass = 'SuperSecretPassword99!';
      await request(app)
        .post('/api/v1/auth/register')
        .send({ email: 'logcheck@example.com', password: secretPass });

      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'logcheck@example.com', password: secretPass });
      const token = loginRes.body.accessToken as string;

      await request(app)
        .get('/api/v1/programs')
        .set('Authorization', `Bearer ${token}`)
        .set('X-Request-ID', 'trace-access-log-1');

      const logLines = logSpy.mock.calls.map((c) => String(c[0]));
      const programsLogRaw = logLines.find((line) => line.includes('trace-access-log-1'));
      expect(programsLogRaw).toBeDefined();

      const parsed = JSON.parse(programsLogRaw!);
      expect(parsed.requestId).toBe('trace-access-log-1');
      expect(parsed.method).toBe('GET');
      expect(parsed.path).toBe('/api/v1/programs');
      expect(parsed.status).toBe(200);
      expect(typeof parsed.latency_ms).toBe('number');
      expect(typeof parsed.userId).toBe('string');

      const allLogs = logLines.join('\n');
      expect(allLogs).not.toContain(secretPass);
      expect(allLogs).not.toContain(token);
      expect(allLogs).not.toContain('Bearer ');
    } finally {
      logSpy.mockRestore();
    }
  });
});
