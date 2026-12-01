/**
 * Domain Layer: доменные ошибки (errors.ts)
 *
 * Репозитории конвертируют специфичные ошибки СУБД (pg error codes)
 * в эти доменные ошибки. Слой контроллеров конвертирует доменные ошибки
 * в HTTP-статусы (404, 409, 400, 500 и т.д.).
 *
 * Таблица маппинга:
 *  ErrNotFound      → HTTP 404 Not Found
 *  ErrAlreadyExists → HTTP 409 Conflict
 *  ErrConflict      → HTTP 409 Conflict
 *  ErrInvalidInput  → HTTP 400 Bad Request
 *  ErrUnauthorized  → HTTP 401 Unauthorized
 *  ErrForbidden     → HTTP 403 Forbidden
 */

export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class ErrNotFound extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 'NOT_FOUND');
  }
}

export class ErrAlreadyExists extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} already exists`, 'ALREADY_EXISTS');
  }
}

export class ErrConflict extends AppError {
  constructor(message = 'Conflict') {
    super(message, 'CONFLICT');
  }
}

export class ErrInvalidInput extends AppError {
  constructor(message = 'Invalid input') {
    super(message, 'INVALID_INPUT');
  }
}

export class ErrUnauthorized extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 'UNAUTHORIZED');
  }
}

export class ErrForbidden extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 'FORBIDDEN');
  }
}

/** Вспомогательные проверки типов */
export const isNotFound = (e: unknown): e is ErrNotFound =>
  e instanceof ErrNotFound;
export const isAlreadyExists = (e: unknown): e is ErrAlreadyExists =>
  e instanceof ErrAlreadyExists;
