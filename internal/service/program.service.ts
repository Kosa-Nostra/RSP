import type { IProgramRepository, ListOptions } from '../repository/repository.js';
import type { Program, CreateProgramInput } from '../domain/program.js';
import { ErrInvalidInput, ErrConflict, ErrNotFound } from '../domain/errors.js';

/**
 * Интерфейс сервиса тренировочных программ.
 * Сервис не знает об HTTP: нет Request/Response, нет статус-кодов.
 */
export interface IProgramService {
  create(input: CreateProgramInput): Promise<Program>;
  getById(id: string): Promise<Program>;
  list(limit: number, offset: number): Promise<Program[]>;
  update(id: string, input: Partial<CreateProgramInput>): Promise<Program>;
  delete(id: string): Promise<void>;
  /** Операция изменения состояния: публикация программы */
  publish(id: string): Promise<Program>;
}

/**
 * ProgramService — сервис второй сущности с бизнес-правилами (ЛР7, T2+T3).
 *
 * Получает репозиторий через конструктор (DI).
 * Поддерживает внедрение источника текущего времени (Clock) — так можно
 * тестировать временные правила при фиксированном времени (ЛР7, T4).
 *
 * Бизнес-правила (не менее трёх, ≥1 зависит от состояния системы):
 *
 *  BR-P1 (инвариант): duration_weeks должен быть от 1 до 52.
 *  BR-P2 (инвариант): days_per_week должен быть от 1 до 7.
 *  BR-P3 (состояние системы): Уже опубликованную программу нельзя
 *         опубликовать повторно — статус «конфликт».
 *  BR-P4 (состояние): Нельзя удалить уже опубликованную (публичную)
 *         программу — она может использоваться другими атлетами.
 */
export class ProgramService implements IProgramService {
  private static readonly VALID_PROGRESSION_TYPES: ReadonlySet<string> = new Set([
    'linear', 'undulating', 'block', 'conjugate',
  ]);

  constructor(private readonly repo: IProgramRepository) {}

  async create(input: CreateProgramInput): Promise<Program> {
    // BR-P1: Длительность от 1 до 52 недель
    if (!input.durationWeeks || input.durationWeeks < 1 || input.durationWeeks > 52) {
      throw new ErrInvalidInput(
        `duration_weeks must be between 1 and 52, got ${input.durationWeeks}`
      );
    }

    // BR-P2: Дней в неделю от 1 до 7
    if (!input.daysPerWeek || input.daysPerWeek < 1 || input.daysPerWeek > 7) {
      throw new ErrInvalidInput(
        `days_per_week must be between 1 and 7, got ${input.daysPerWeek}`
      );
    }

    // Тип прогрессии — если передан, должен быть допустимым
    if (input.progressionType && !ProgramService.VALID_PROGRESSION_TYPES.has(input.progressionType)) {
      throw new ErrInvalidInput(
        `Invalid progression_type "${input.progressionType}". ` +
        `Allowed: ${[...ProgramService.VALID_PROGRESSION_TYPES].join(', ')}`
      );
    }

    return this.repo.create({
      ...input,
      progressionType: input.progressionType ?? 'linear',
      isPublic: input.isPublic ?? false,
    });
  }

  async getById(id: string): Promise<Program> {
    if (!id || id.trim().length === 0) {
      throw new ErrInvalidInput('Program id cannot be empty');
    }
    return this.repo.getById(id);
  }

  async list(limit: number, offset: number): Promise<Program[]> {
    const safeLimit = Math.min(Math.max(limit || 20, 1), 100);
    const safeOffset = Math.max(offset || 0, 0);
    return this.repo.list({ limit: safeLimit, offset: safeOffset } as ListOptions);
  }

  async update(id: string, input: Partial<CreateProgramInput>): Promise<Program> {
    if (!id) throw new ErrInvalidInput('Program id cannot be empty');

    // Если передаётся duration_weeks — проверяем BR-P1
    if (input.durationWeeks !== undefined) {
      if (input.durationWeeks < 1 || input.durationWeeks > 52) {
        throw new ErrInvalidInput(
          `duration_weeks must be between 1 and 52, got ${input.durationWeeks}`
        );
      }
    }

    // Если передаётся days_per_week — проверяем BR-P2
    if (input.daysPerWeek !== undefined) {
      if (input.daysPerWeek < 1 || input.daysPerWeek > 7) {
        throw new ErrInvalidInput(
          `days_per_week must be between 1 and 7, got ${input.daysPerWeek}`
        );
      }
    }

    // Проверяем существование
    await this.repo.getById(id);
    return this.repo.update(id, input);
  }

  async delete(id: string): Promise<void> {
    if (!id) throw new ErrNotFound('Program');

    // BR-P4: Нельзя удалить уже опубликованную программу
    const program = await this.repo.getById(id);
    if (program.isPublic) {
      throw new ErrConflict(
        `Cannot delete a published program (id=${id}). Unpublish it first.`
      );
    }

    return this.repo.delete(id);
  }

  /**
   * publish — операция изменения состояния (ЛР7, T2):
   * переводит программу в публичный статус (is_public = true).
   *
   * BR-P3: Если программа уже опубликована — конфликт (409).
   */
  async publish(id: string): Promise<Program> {
    if (!id) throw new ErrInvalidInput('Program id cannot be empty');

    // Получаем текущее состояние
    const program = await this.repo.getById(id);

    // BR-P3: Уже опубликована → конфликт
    if (program.isPublic) {
      throw new ErrConflict(`Program (id=${id}) is already published`);
    }

    return this.repo.update(id, { isPublic: true });
  }
}
