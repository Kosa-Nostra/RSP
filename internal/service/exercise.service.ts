import type { IExerciseRepository, ListOptions } from '../repository/repository.js';
import type { Exercise, CreateExerciseInput } from '../domain/exercise.js';
import { ErrInvalidInput, ErrNotFound } from '../domain/errors.js';

/**
 * Интерфейс сервиса упражнений.
 * Сервис не знает об HTTP: нет Request/Response, нет статус-кодов.
 * Это позволяет вызывать его из HTTP-обработчика, CLI или очереди задач.
 */
export interface IExerciseService {
  create(input: CreateExerciseInput): Promise<Exercise>;
  getById(id: string): Promise<Exercise>;
  list(limit: number, offset: number): Promise<Exercise[]>;
  update(id: string, input: Partial<CreateExerciseInput>): Promise<Exercise>;
  delete(id: string): Promise<void>;
}

/**
 * ExerciseService — сервис первой сущности (полный CRUD).
 * Содержит бизнес-правила для упражнений.
 *
 * Сервис получает репозиторий извне (Dependency Injection) —
 * это позволяет тестировать его без реальной БД.
 *
 * Бизнес-правила (ЛР7, T3 — ≥1 правило для первой сущности):
 *  BR-E1: Название упражнения не может быть пустым.
 *  BR-E2: Допустимые значения movement_pattern строго фиксированы.
 */
export class ExerciseService implements IExerciseService {
  private static readonly VALID_PATTERNS: ReadonlySet<string> = new Set([
    'squat', 'bench', 'deadlift', 'ohp', 'row', 'pull', 'accessory',
  ]);

  constructor(private readonly repo: IExerciseRepository) {}

  async create(input: CreateExerciseInput): Promise<Exercise> {
    // BR-E1: Название не может быть пустым
    if (!input.name || input.name.trim().length === 0) {
      throw new ErrInvalidInput('Exercise name cannot be empty');
    }

    // BR-E2: Паттерн движения должен быть из допустимого списка
    if (!ExerciseService.VALID_PATTERNS.has(input.movementPattern)) {
      throw new ErrInvalidInput(
        `Invalid movement_pattern "${input.movementPattern}". ` +
        `Allowed: ${[...ExerciseService.VALID_PATTERNS].join(', ')}`
      );
    }

    return this.repo.create(input);
  }

  async getById(id: string): Promise<Exercise> {
    if (!id || id.trim().length === 0) {
      throw new ErrInvalidInput('Exercise id cannot be empty');
    }
    return this.repo.getById(id);
  }

  async list(limit: number, offset: number): Promise<Exercise[]> {
    const safeLimit = Math.min(Math.max(limit || 20, 1), 100);
    const safeOffset = Math.max(offset || 0, 0);
    return this.repo.list({ limit: safeLimit, offset: safeOffset } as ListOptions);
  }

  async update(id: string, input: Partial<CreateExerciseInput>): Promise<Exercise> {
    if (!id) throw new ErrInvalidInput('Exercise id cannot be empty');

    // BR-E2: Если передан movement_pattern — он должен быть допустимым
    if (input.movementPattern && !ExerciseService.VALID_PATTERNS.has(input.movementPattern)) {
      throw new ErrInvalidInput(
        `Invalid movement_pattern "${input.movementPattern}". ` +
        `Allowed: ${[...ExerciseService.VALID_PATTERNS].join(', ')}`
      );
    }

    // Проверяем существование записи — репозиторий бросит ErrNotFound если нет
    await this.repo.getById(id);
    return this.repo.update(id, input);
  }

  async delete(id: string): Promise<void> {
    if (!id) throw new ErrNotFound('Exercise');
    return this.repo.delete(id);
  }
}
