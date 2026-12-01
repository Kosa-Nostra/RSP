import type { IProgramRepository, ListOptions } from '../repository/repository.js';
import type { Program, CreateProgramInput } from '../domain/program.js';
import type { AuthUserClaims } from './auth.service.js';
import { ErrInvalidInput, ErrConflict, ErrNotFound, ErrForbidden } from '../domain/errors.js';

/**
 * Интерфейс сервиса тренировочных программ.
 * Сервис не знает об HTTP: нет Request/Response, нет статус-кодов.
 */
export interface IProgramService {
  create(input: CreateProgramInput, actor: AuthUserClaims): Promise<Program>;
  getById(id: string, actor: AuthUserClaims): Promise<Program>;
  list(limit: number, offset: number, actor: AuthUserClaims): Promise<Program[]>;
  update(id: string, input: Partial<CreateProgramInput>, actor: AuthUserClaims): Promise<Program>;
  delete(id: string, actor: AuthUserClaims): Promise<void>;
  /** Операция изменения состояния: публикация программы */
  publish(id: string, actor: AuthUserClaims): Promise<Program>;
}

/**
 * ProgramService — сервис второй сущности с бизнес-правилами и контролем владения (ЛР7–ЛР9).
 *
 * Бизнес-правила:
 *  BR-P1 (инвариант): duration_weeks должен быть от 1 до 52.
 *  BR-P2 (инвариант): days_per_week должен быть от 1 до 7.
 *  BR-P3 (состояние системы): Уже опубликованную программу нельзя
 *         опубликовать повторно — ErrConflict (409).
 *  BR-P4 (состояние системы): Нельзя удалить уже опубликованную
 *         программу — ErrConflict (409).
 *  BR-P5 (предметное правило): Линейная прогрессия (linear) применима
 *         только для циклов до 16 недель — ErrInvalidInput (400).
 *  BR-P6 (владение ресурсом, ЛР9 А7): Изменять, удалять и публиковать программу
 *         может только её владелец (authorId === actor.userId) или admin — иначе ErrForbidden (403).
 *         Приватную программу другого пользователя нельзя просматривать — ErrForbidden (403).
 */
export class ProgramService implements IProgramService {
  private static readonly VALID_PROGRESSION_TYPES: ReadonlySet<string> = new Set([
    'linear', 'undulating', 'block', 'conjugate',
  ]);
  private static readonly MAX_LINEAR_WEEKS = 16;

  constructor(private readonly repo: IProgramRepository) {}

  private assertCanRead(program: Program, actor: AuthUserClaims): void {
    if (actor.role === 'admin') return;
    if (program.isPublic) return;
    if (program.authorId === actor.userId) return;
    throw new ErrForbidden("access denied to another user's program");
  }

  private assertCanModify(program: Program, actor: AuthUserClaims): void {
    if (actor.role === 'admin') return;
    if (program.authorId === actor.userId) return;
    throw new ErrForbidden("access denied to another user's program");
  }

  async create(input: CreateProgramInput, actor: AuthUserClaims): Promise<Program> {
    if (!input.durationWeeks || input.durationWeeks < 1 || input.durationWeeks > 52) {
      throw new ErrInvalidInput(
        `duration_weeks must be between 1 and 52, got ${input.durationWeeks}`,
      );
    }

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

    if (progressionType === 'linear' && input.durationWeeks > ProgramService.MAX_LINEAR_WEEKS) {
      throw new ErrInvalidInput(
        `Linear progression programs cannot exceed ${ProgramService.MAX_LINEAR_WEEKS} weeks; ` +
        `use block, undulating, or conjugate periodization`,
      );
    }

    // Обычный пользователь всегда создаёт программу от своего имени
    const authorId = actor.role === 'admin'
      ? (input.authorId ?? actor.userId)
      : actor.userId;

    return this.repo.create({
      ...input,
      authorId,
      progressionType,
      isPublic: input.isPublic ?? false,
    });
  }

  async getById(id: string, actor: AuthUserClaims): Promise<Program> {
    if (!id || id.trim().length === 0) {
      throw new ErrInvalidInput('Program id cannot be empty');
    }
    const program = await this.repo.getById(id);
    this.assertCanRead(program, actor);
    return program;
  }

  async list(limit: number, offset: number, actor: AuthUserClaims): Promise<Program[]> {
    const safeLimit = Math.min(Math.max(limit || 20, 1), 100);
    const safeOffset = Math.max(offset || 0, 0);
    const options: ListOptions = {
      limit: safeLimit,
      offset: safeOffset,
      ...(actor.role !== 'admin' ? { visibleToUserId: actor.userId } : {}),
    };
    return this.repo.list(options);
  }

  async update(id: string, input: Partial<CreateProgramInput>, actor: AuthUserClaims): Promise<Program> {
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
    this.assertCanModify(current, actor);

    const nextProgression = input.progressionType ?? current.progressionType;
    const nextDuration = input.durationWeeks ?? current.durationWeeks;

    if (nextProgression === 'linear' && nextDuration > ProgramService.MAX_LINEAR_WEEKS) {
      throw new ErrInvalidInput(
        `Linear progression programs cannot exceed ${ProgramService.MAX_LINEAR_WEEKS} weeks; ` +
        `use block, undulating, or conjugate periodization`,
      );
    }

    return this.repo.update(id, input);
  }

  async delete(id: string, actor: AuthUserClaims): Promise<void> {
    if (!id) throw new ErrNotFound('Program');

    const program = await this.repo.getById(id);
    this.assertCanModify(program, actor);

    if (program.isPublic) {
      throw new ErrConflict(
        `Cannot delete a published program (id=${id}). Unpublish it first.`,
      );
    }

    return this.repo.delete(id);
  }

  async publish(id: string, actor: AuthUserClaims): Promise<Program> {
    if (!id) throw new ErrInvalidInput('Program id cannot be empty');

    const program = await this.repo.getById(id);
    this.assertCanModify(program, actor);

    if (program.isPublic) {
      throw new ErrConflict(`Program (id=${id}) is already published`);
    }

    return this.repo.update(id, { isPublic: true });
  }
}
