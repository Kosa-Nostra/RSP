/**
 * Модульные тесты сервиса тренировочных программ (ЛР7, T7)
 *
 * Используют заглушки (mock) репозиториев — не требуют БД.
 * Запуск: npm test
 *
 * Покрытые сценарии (≥2, как требует T7):
 *  Сц-1: Нарушение BR-P1 (duration_weeks > 52) → ErrInvalidInput
 *  Сц-2: Нарушение BR-P2 (days_per_week = 0) → ErrInvalidInput
 *  Сц-3: Нарушение BR-P3 (повторная публикация) → ErrConflict
 *  Сц-4: Успешное создание программы → возвращает объект с id
 *  Сц-5: Успешная первичная публикация → is_public становится true
 *  Сц-6: BR-P4: удаление опубликованной программы → ErrConflict
 */

import { describe, it, expect, vi } from 'vitest';
import { ProgramService } from '../service/program.service.js';
import type { IProgramRepository } from '../repository/repository.js';
import type { Program } from '../domain/program.js';
import { ErrInvalidInput, ErrConflict, ErrNotFound } from '../domain/errors.js';

// ---------------------------------------------------------------------------
// Вспомогательные функции для создания mock-программ
// ---------------------------------------------------------------------------
function makeProgram(overrides: Partial<Program> = {}): Program {
  return {
    id: 'prog-uuid-001',
    title: 'GZCLP 4-Day',
    authorId: null,
    durationWeeks: 12,
    daysPerWeek: 4,
    progressionType: 'linear',
    isPublic: false,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

/** Создаёт mock IProgramRepository с заглушками для всех методов */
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

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------
describe('ProgramService — модульные тесты с заглушками репозитория', () => {

  // --- Сц-1: Нарушение бизнес-правила BR-P1 ---
  it('Сц-1: duration_weeks > 52 → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockRepo();
    const service = new ProgramService(repo);

    await expect(
      service.create({
        title: 'Too Long Program',
        authorId: null,
        durationWeeks: 100,  // ← нарушение BR-P1
        daysPerWeek: 3,
        progressionType: 'linear',
        isPublic: false,
      })
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    // Репозиторий не должен быть вызван — проверка на уровне сервиса
    expect(repo.create).not.toHaveBeenCalled();
  });

  // --- Сц-2: Нарушение бизнес-правила BR-P2 ---
  it('Сц-2: days_per_week = 0 → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockRepo();
    const service = new ProgramService(repo);

    await expect(
      service.create({
        title: 'Zero Days Program',
        authorId: null,
        durationWeeks: 8,
        daysPerWeek: 0,  // ← нарушение BR-P2
        progressionType: 'linear',
        isPublic: false,
      })
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });

  // --- Сц-3: Нарушение BR-P3 — повторная публикация ---
  it('Сц-3: publish уже опубликованной программы → выбрасывает ErrConflict', async () => {
    // Репозиторий возвращает программу, которая уже is_public: true
    const alreadyPublishedProgram = makeProgram({ isPublic: true });
    const repo = makeMockRepo({
      getById: vi.fn().mockResolvedValue(alreadyPublishedProgram),
    });
    const service = new ProgramService(repo);

    await expect(
      service.publish('prog-uuid-001')
    ).rejects.toBeInstanceOf(ErrConflict);

    // update не должен быть вызван — конфликт обнаружен раньше
    expect(repo.update).not.toHaveBeenCalled();
  });

  // --- Сц-4: Успешное создание ---
  it('Сц-4: успешное создание программы с корректными данными', async () => {
    const createdProgram = makeProgram({ id: 'new-id-123' });
    const repo = makeMockRepo({
      create: vi.fn().mockResolvedValue(createdProgram),
    });
    const service = new ProgramService(repo);

    const result = await service.create({
      title: 'Valid Program',
      authorId: null,
      durationWeeks: 8,
      daysPerWeek: 3,
      progressionType: 'linear',
      isPublic: false,
    });

    expect(result.id).toBe('new-id-123');
    expect(repo.create).toHaveBeenCalledOnce();
  });

  // --- Сц-5: Успешная первичная публикация ---
  it('Сц-5: publish неопубликованной программы → возвращает программу с is_public=true', async () => {
    const unpublished = makeProgram({ isPublic: false });
    const published = makeProgram({ isPublic: true });
    const repo = makeMockRepo({
      getById: vi.fn().mockResolvedValue(unpublished),
      update: vi.fn().mockResolvedValue(published),
    });
    const service = new ProgramService(repo);

    const result = await service.publish('prog-uuid-001');

    expect(result.isPublic).toBe(true);
    expect(repo.update).toHaveBeenCalledWith('prog-uuid-001', { isPublic: true });
  });

  // --- Сц-6: BR-P4 — удаление опубликованной программы ---
  it('Сц-6: delete опубликованной программы → выбрасывает ErrConflict', async () => {
    const published = makeProgram({ isPublic: true });
    const repo = makeMockRepo({
      getById: vi.fn().mockResolvedValue(published),
    });
    const service = new ProgramService(repo);

    await expect(
      service.delete('prog-uuid-001')
    ).rejects.toBeInstanceOf(ErrConflict);

    expect(repo.delete).not.toHaveBeenCalled();
  });

  // --- Сц-7: BR-P5 — линейная прогрессия > 16 недель ---
  it('Сц-7: linear программа длиннее 16 недель → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockRepo();
    const service = new ProgramService(repo);

    await expect(
      service.create({
        title: 'Too Long Linear',
        authorId: null,
        durationWeeks: 24,  // допустимо по схеме (1..52), но нарушает BR-P5 для linear
        daysPerWeek: 4,
        progressionType: 'linear',
        isPublic: false,
      })
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Тесты ExerciseService — проверка нарушения бизнес-правил (T7 требует ≥2 теста)
// ---------------------------------------------------------------------------
import { ExerciseService } from '../service/exercise.service.js';
import type { IExerciseRepository } from '../repository/repository.js';
import type { Exercise } from '../domain/exercise.js';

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

  // --- Сц-7: Пустое имя упражнения → BR-E1 ---
  it('Сц-7: пустое name → выбрасывает ErrInvalidInput', async () => {
    const repo = makeMockExerciseRepo();
    const service = new ExerciseService(repo);

    await expect(
      service.create({
        name: '',       // ← нарушение BR-E1
        muscleGroup: 'quadriceps',
        movementPattern: 'squat',
        equipment: 'barbell',
      })
    ).rejects.toBeInstanceOf(ErrInvalidInput);

    expect(repo.create).not.toHaveBeenCalled();
  });

  // --- Сц-8: Успешный сценарий создания упражнения ---
  it('Сц-8: успешное создание упражнения → возвращает объект с id', async () => {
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
