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
 * ProgramService — сервис второй сущности с бизнес-правилами (ЛР7 + ЛР8).
 *
 * Бизнес-правила:
 *  BR-P1 (инвариант): duration_weeks должен быть от 1 до 52.
 *  BR-P2 (инвариант): days_per_week должен быть от 1 до 7.
 *  BR-P3 (состояние системы): Уже опубликованную программу нельзя
 *         опубликовать повторно — ErrConflict (409).
 *  BR-P4 (состояние системы): Нельзя удалить уже опубликованную
 *         программу — ErrConflict (409).
 *  BR-P5 (предметное правило): Линейная прогрессия (linear) применима
 *         только для циклов до 16 недель — для более длительных программ
 *         необходима блочная/волнообразная/сопряжённая периодизация — ErrInvalidInput (400).
 */
export class ProgramService implements IProgramService {
  private static readonly VALID_PROGRESSION_TYPES: ReadonlySet<string> = new Set([
    'linear', 'undulating', 'block', 'conjugate',
  ]);
  private static readonly MAX_LINEAR_WEEKS = 16;

  constructor(private readonly repo: IProgramRepository) {}

  async create(input: CreateProgramInput): Promise<Program> {
    // BR-P1: Длительность от 1 до 52 недель
    if (!input.durationWeeks || input.durationWeeks < 1 || input.durationWeeks > 52) {
      throw new ErrInvalidInput(
        `duration_weeks must be between 1 and 52, got ${input.durationWeeks}`,
      );
    }

    // BR-P2: Дней в неделю от 1 до 7
    if (!input.daysPerWeek || input.daysPerWeek < 1 || input.daysPerWeek > 7) {
      throw new ErrInvalidInput(
        `days_per_week must be between 1 and 7, got ${input.daysPerWeek}`,
      );
    }

    const progressionType = input.progressionType ?? 'linear';
    if (!ProgramService.VALID_PROGRESSION_TYPES.has(progressionType)) {
      throw new ErrInvalidInput(
        `Invalid progression_type "${progressionType}". ` +
        `Allowed: ${[...ProgramService.VALID_PROGRESSION_TYPES].join(', ')}`,
      );
    }

    // BR-P5: Линейная прогрессия ограничена 16 неделями
    if (progressionType === 'linear' && input.durationWeeks > ProgramService.MAX_LINEAR_WEEKS) {
      throw new ErrInvalidInput(
        `Linear progression programs cannot exceed ${ProgramService.MAX_LINEAR_WEEKS} weeks; ` +
        `use block, undulating, or conjugate periodization`,
      );
    }

    return this.repo.create({
      ...input,
      progressionType,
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

    if (input.durationWeeks !== undefined) {
      if (input.durationWeeks < 1 || input.durationWeeks > 52) {
        throw new ErrInvalidInput(
          `duration_weeks must be between 1 and 52, got ${input.durationWeeks}`,
        );
      }
    }

    if (input.daysPerWeek !== undefined) {
      if (input.daysPerWeek < 1 || input.daysPerWeek > 7) {
        throw new ErrInvalidInput(
          `days_per_week must be between 1 and 7, got ${input.daysPerWeek}`,
        );
      }
    }

    const current = await this.repo.getById(id);
    const nextProgression = input.progressionType ?? current.progressionType;
    const nextDuration = input.durationWeeks ?? current.durationWeeks;

    // BR-P5: Линейная прогрессия ограничена 16 неделями
    if (nextProgression === 'linear' && nextDuration > ProgramService.MAX_LINEAR_WEEKS) {
      throw new ErrInvalidInput(
        `Linear progression programs cannot exceed ${ProgramService.MAX_LINEAR_WEEKS} weeks; ` +
        `use block, undulating, or conjugate periodization`,
      );
    }

    return this.repo.update(id, input);
  }

  async delete(id: string): Promise<void> {
    if (!id) throw new ErrNotFound('Program');

    // BR-P4: Нельзя удалить уже опубликованную программу
    const program = await this.repo.getById(id);
    if (program.isPublic) {
      throw new ErrConflict(
        `Cannot delete a published program (id=${id}). Unpublish it first.`,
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

    const program = await this.repo.getById(id);

    // BR-P3: Уже опубликована → конфликт
    if (program.isPublic) {
      throw new ErrConflict(`Program (id=${id}) is already published`);
    }

    return this.repo.update(id, { isPublic: true });
  }
}
