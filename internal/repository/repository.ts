import type { User, CreateUserInput } from '../domain/user.js';
import type { Exercise, CreateExerciseInput } from '../domain/exercise.js';
import type { Program, CreateProgramInput } from '../domain/program.js';

/**
 * Интерфейсы репозиториев (Repository Layer)
 *
 * Объявляются отдельно от реализаций, чтобы:
 * - Сервисный слой зависел от абстракций, а не от PostgreSQL-специфичного кода (DIP).
 * - Тесты сервисов могли использовать mock-репозитории без реальной БД.
 *
 * Первый параметр каждого метода — AbortSignal (аналог context.Context в Go):
 * при разрыве HTTP-соединения запрос к БД тоже отменяется.
 */

export interface ListOptions {
  limit: number;
  offset: number;
  /** Опциональная фильтрация для списка программ: свои или публичные (ЛР9, А7) */
  visibleToUserId?: string;
}

// ---------------------------------------------------------------------------
// UserRepository
// ---------------------------------------------------------------------------
export interface IUserRepository {
  /** Создает пользователя; id и createdAt заполняются СУБД через RETURNING */
  create(input: CreateUserInput, signal?: AbortSignal): Promise<User>;
  getById(id: string, signal?: AbortSignal): Promise<User>;
  /** Поиск по уникальному полю email (для авторизации) */
  getByEmail(email: string, signal?: AbortSignal): Promise<User>;
  list(options: ListOptions, signal?: AbortSignal): Promise<User[]>;
  delete(id: string, signal?: AbortSignal): Promise<void>;
}

// ---------------------------------------------------------------------------
// ExerciseRepository
// ---------------------------------------------------------------------------
export interface IExerciseRepository {
  create(input: CreateExerciseInput, signal?: AbortSignal): Promise<Exercise>;
  getById(id: string, signal?: AbortSignal): Promise<Exercise>;
  list(options: ListOptions, signal?: AbortSignal): Promise<Exercise[]>;
  update(id: string, input: Partial<CreateExerciseInput>, signal?: AbortSignal): Promise<Exercise>;
  delete(id: string, signal?: AbortSignal): Promise<void>;
}

// ---------------------------------------------------------------------------
// ProgramRepository
// ---------------------------------------------------------------------------
export interface IProgramRepository {
  create(input: CreateProgramInput, signal?: AbortSignal): Promise<Program>;
  getById(id: string, signal?: AbortSignal): Promise<Program>;
  list(options: ListOptions, signal?: AbortSignal): Promise<Program[]>;
  update(id: string, input: Partial<CreateProgramInput>, signal?: AbortSignal): Promise<Program>;
  delete(id: string, signal?: AbortSignal): Promise<void>;
}
