/**
 * Модульные тесты сервисного слоя (ЛР7 + ЛР9)
 *
 * Используют заглушки (mock) репозиториев — не требуют БД.
 * Запуск: npm test
 */

import { describe, it, expect, vi } from 'vitest';
import { ProgramService } from '../service/program.service.js';
import { ExerciseService } from '../service/exercise.service.js';
import { AuthService, JwtTokenService, type AuthUserClaims } from '../service/auth.service.js';
import type { IProgramRepository, IExerciseRepository, IUserRepository } from '../repository/repository.js';
import type { Program } from '../domain/program.js';
import type { Exercise } from '../domain/exercise.js';
import type { User } from '../domain/user.js';
import { ErrInvalidInput, ErrConflict, ErrForbidden, ErrNotFound, ErrUnauthorized } from '../domain/errors.js';

const OWNER_ACTOR: AuthUserClaims = { userId: 'user-owner-1', role: 'user' };
const OTHER_ACTOR: AuthUserClaims = { userId: 'user-other-2', role: 'user' };
const ADMIN_ACTOR: AuthUserClaims = { userId: 'user-admin-0', role: 'admin' };

function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: 'prog-uuid-001',
    title: 'GZCLP 4-Day',
    authorId: OWNER_ACTOR.userId,
    durationWeeks: 12,
    daysPerWeek: 4,
    progressionType: 'linear',
    isPublic: false,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function makeMockRepo(overrides: Partial<IProgramRepository> = {}): IProgramRepository {
  return {
    create: vi.fn().mockResolvedValue(makeProgram()),
    getById: vi.fn().mockResolvedValue(makeProgram()),
    list: vi.fn().mockResolvedValue([]),
    update: vi.fn().mockResolvedValue(makeProgram({ isPublic: true })),
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('ProgramService — модульные тесты с заглушками репозитория', () => {
  it('Сц-1: duration_weeks > 52 → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockRepo();
    const service = new ProgramService(repo);

    await expect(
      service.create({
        title: 'Too Long Program',
        authorId: null,
        durationWeeks: 100,
        daysPerWeek: 3,
        progressionType: 'linear',
        isPublic: false,
      }, OWNER_ACTOR),
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });

  it('Сц-2: days_per_week = 0 → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockRepo();
    const service = new ProgramService(repo);

    await expect(
      service.create({
        title: 'Zero Days Program',
        authorId: null,
        durationWeeks: 8,
        daysPerWeek: 0,
        progressionType: 'linear',
        isPublic: false,
      }, OWNER_ACTOR),
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });

  it('Сц-3: publish уже опубликованной программы → выбрасывает ErrConflict', async () => {
    const alreadyPublishedProgram = makeProgram({ isPublic: true });
    const repo = makeMockRepo({
      getById: vi.fn().mockResolvedValue(alreadyPublishedProgram),
    });
    const service = new ProgramService(repo);

    await expect(
      service.publish('prog-uuid-001', OWNER_ACTOR),
    ).rejects.toBeInstanceOf(ErrConflict);

    expect(repo.update).not.toHaveBeenCalled();
  });

  it('Сц-4: успешное создание программы с корректными данными (authorId берётся из actor)', async () => {
    const createdProgram = makeProgram({ id: 'new-id-123' });
    const repo = makeMockRepo({
      create: vi.fn().mockResolvedValue(createdProgram),
    });
    const service = new ProgramService(repo);

    const result = await service.create({
      title: 'Valid Program',
      authorId: 'someone-else',
      durationWeeks: 8,
      daysPerWeek: 3,
      progressionType: 'linear',
      isPublic: false,
    }, OWNER_ACTOR);

    expect(result.id).toBe('new-id-123');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ authorId: OWNER_ACTOR.userId }),
    );
  });

  it('Сц-5: publish неопубликованной программы → возвращает программу с is_public=true', async () => {
    const unpublished = makeProgram({ isPublic: false });
    const published = makeProgram({ isPublic: true });
    const repo = makeMockRepo({
      getById: vi.fn().mockResolvedValue(unpublished),
      update: vi.fn().mockResolvedValue(published),
    });
    const service = new ProgramService(repo);

    const result = await service.publish('prog-uuid-001', OWNER_ACTOR);

    expect(result.isPublic).toBe(true);
    expect(repo.update).toHaveBeenCalledWith('prog-uuid-001', { isPublic: true });
  });

  it('Сц-6: delete опубликованной программы → выбрасывает ErrConflict', async () => {
    const published = makeProgram({ isPublic: true });
    const repo = makeMockRepo({
      getById: vi.fn().mockResolvedValue(published),
    });
    const service = new ProgramService(repo);

    await expect(
      service.delete('prog-uuid-001', OWNER_ACTOR),
    ).rejects.toBeInstanceOf(ErrConflict);

    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('Сц-7: linear программа длиннее 16 недель → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockRepo();
    const service = new ProgramService(repo);

    await expect(
      service.create({
        title: 'Too Long Linear',
        authorId: null,
        durationWeeks: 24,
        daysPerWeek: 4,
        progressionType: 'linear',
        isPublic: false,
      }, OWNER_ACTOR),
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });

  it('Сц-8 (Ownership): чужой пользователь не может удалить/просмотреть приватную программу → ErrForbidden', async () => {
    const repo = makeMockRepo({
      getById: vi.fn().mockResolvedValue(makeProgram({ isPublic: false })),
    });
    const service = new ProgramService(repo);

    await expect(service.getById('prog-uuid-001', OTHER_ACTOR)).rejects.toBeInstanceOf(ErrForbidden);
    await expect(service.delete('prog-uuid-001', OTHER_ACTOR)).rejects.toBeInstanceOf(ErrForbidden);
    expect(repo.delete).not.toHaveBeenCalled();

    // Администратору доступ разрешён
    const asAdmin = await service.getById('prog-uuid-001', ADMIN_ACTOR);
    expect(asAdmin.id).toBe('prog-uuid-001');
  });
});

function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: 'ex-uuid-001',
    name: 'Squat',
    muscleGroup: 'quadriceps',
    movementPattern: 'squat',
    equipment: 'barbell',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

function makeMockExerciseRepo(overrides: Partial<IExerciseRepository> = {}): IExerciseRepository {
  return {
    create: vi.fn().mockResolvedValue(makeExercise()),
    getById: vi.fn().mockResolvedValue(makeExercise()),
    list: vi.fn().mockResolvedValue([]),
    update: vi.fn().mockResolvedValue(makeExercise()),
    delete: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('ExerciseService — модульные тесты с заглушками репозитория', () => {
  it('Сц-9: пустое name → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockExerciseRepo();
    const service = new ExerciseService(repo);

    await expect(
      service.create({
        name: '',
        muscleGroup: 'quadriceps',
        movementPattern: 'squat',
        equipment: 'barbell',
      }),
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });

  it('Сц-10: успешное создание упражнения → возвращает объект с id', async () => {
    const created = makeExercise({ id: 'new-ex-id' });
    const repo = makeMockExerciseRepo({
      create: vi.fn().mockResolvedValue(created),
    });
    const service = new ExerciseService(repo);

    const result = await service.create({
      name: 'Deadlift',
      muscleGroup: 'posterior chain',
      movementPattern: 'deadlift',
      equipment: 'barbell',
    });

    expect(result.id).toBe('new-ex-id');
    expect(repo.create).toHaveBeenCalledOnce();
  });
});

describe('AuthService — модульные тесты регистрации, хэширования и JWT (ЛР9)', () => {
  const tokenService = new JwtTokenService('unit-test-jwt-secret-key', 3600);

  function makeMockUserRepo(overrides: Partial<IUserRepository> = {}): IUserRepository {
    return {
      create: vi.fn(),
      getById: vi.fn(),
      getByEmail: vi.fn().mockRejectedValue(new ErrNotFound('User')),
      list: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    };
  }

  it('Регистрация хэширует пароль и не возвращает passwordHash', async () => {
    let savedHash = '';
    const userRepo = makeMockUserRepo({
      create: vi.fn().mockImplementation(async (input) => {
        savedHash = input.passwordHash;
        return {
          id: 'u-1',
          email: input.email,
          passwordHash: input.passwordHash,
          name: input.name,
          role: input.role,
          experience: input.experience,
          createdAt: new Date('2026-01-01T00:00:00Z'),
        } satisfies User;
      }),
    });

    const auth = new AuthService(userRepo, tokenService);
    const created = await auth.register({ email: 'User@Example.com', password: 'StrongPassword123' });

    expect(created.email).toBe('user@example.com');
    expect(created.role).toBe('user');
    expect('passwordHash' in created).toBe(false);
    expect(savedHash).not.toBe('StrongPassword123');
    expect(savedHash.startsWith('$2')).toBe(true);
  });

  it('Повторная регистрация существующего email → ErrConflict', async () => {
    const userRepo = makeMockUserRepo({
      getByEmail: vi.fn().mockResolvedValue({
        id: 'u-1',
        email: 'dup@example.com',
        passwordHash: '$2b$10$hash',
        name: 'Dup',
        role: 'user',
        experience: 'beginner',
        createdAt: new Date(),
      }),
    });

    const auth = new AuthService(userRepo, tokenService);
    await expect(
      auth.register({ email: 'dup@example.com', password: 'StrongPassword123' }),
    ).rejects.toBeInstanceOf(ErrConflict);
  });

  it('Вход с неверным паролем → ErrUnauthorized с общим сообщением', async () => {
    const store: User[] = [];
    const userRepo = makeMockUserRepo({
      getByEmail: vi.fn().mockImplementation(async (email) => {
        const found = store.find((u) => u.email === email);
        if (!found) throw new ErrNotFound('User');
        return found;
      }),
      create: vi.fn().mockImplementation(async (input) => {
        const u: User = {
          id: 'u-1',
          email: input.email,
          passwordHash: input.passwordHash,
          name: input.name,
          role: input.role,
          experience: input.experience,
          createdAt: new Date(),
        };
        store.push(u);
        return u;
      }),
    });

    const auth = new AuthService(userRepo, tokenService);
    await auth.register({ email: 'login@example.com', password: 'CorrectPassword1' });

    await expect(
      auth.login({ email: 'login@example.com', password: 'WrongPassword1' }),
    ).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      message: 'invalid email or password',
    });

    await expect(
      auth.login({ email: 'unknown@example.com', password: 'WrongPassword1' }),
    ).rejects.toBeInstanceOf(ErrUnauthorized);

    const tokenRes = await auth.login({ email: 'login@example.com', password: 'CorrectPassword1' });
    const claims = tokenService.verify(tokenRes.accessToken);
    expect(claims.userId).toBe('u-1');
    expect(claims.role).toBe('user');
  });
});
