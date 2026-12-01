import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import {
  ErrNotFound,
  ErrAlreadyExists,
  ErrConflict,
  ErrInvalidInput,
  ErrUnauthorized,
  ErrForbidden,
  AppError,
} from '../domain/errors.js';
import type { ErrorDetailDTO, ErrorResponseDTO } from '../dto/common.dto.js';
import { ValidationRequestError, type ValidationTarget } from './validate.middleware.js';

function makeErrorResponse(
  code: string,
  message: string,
  requestId: string,
  details?: ErrorDetailDTO[],
): ErrorResponseDTO {
  const error: ErrorResponseDTO['error'] = {
    code,
    message,
    requestId,
    timestamp: new Date().toISOString(),
  };
  if (details && details.length > 0) {
    error.details = details;
  }
  return { error };
}

function formatZodIssues(zodError: ZodError, target: ValidationTarget): ErrorDetailDTO[] {
  const details: ErrorDetailDTO[] = [];

  for (const issue of zodError.issues) {
    if (issue.code === 'unrecognized_keys' && 'keys' in issue && Array.isArray(issue.keys)) {
      const prefix = issue.path.map(String);
      for (const key of issue.keys) {
        details.push({
          field: [...prefix, key].join('.'),
          issue: 'unknown field is not allowed',
        });
      }
      continue;
    }

    const field = issue.path.length > 0 ? issue.path.map(String).join('.') : target;
    details.push({ field, issue: issue.message });
  }

  return details;
}

function isMalformedBodyZodError(zodError: ZodError, target: ValidationTarget): boolean {
  if (target !== 'body' || zodError.issues.length === 0) {
    return false;
  }

  return zodError.issues.every(
    (issue) =>
      issue.code === 'unrecognized_keys' ||
      (issue.code === 'invalid_type' && issue.input !== undefined && issue.input !== null),
  );
}

/**
 * centralErrorHandler — единственное место в программе, где все ошибки
 * преобразуются в HTTP-ответы единого формата (ЛР8, B5, B6, B7).
 *
 * Таблица кодов ошибок API (Таблица 3 ЛР8):
 *  VALIDATION_ERROR → 400 (нарушены правила валидации DTO или параметров пути/запроса)
 *  MALFORMED_JSON   → 400 (синтаксическая ошибка JSON, неверный тип значения, неизвестное поле)
 *  INVALID_INPUT    → 400 (нарушено бизнес-правило в сервисном слое)
 *  UNAUTHORIZED     → 401 (ошибка аутентификации: неверный логин/пароль или токен)
 *  FORBIDDEN        → 403 (недостаточно прав или попытка доступа к чужому ресурсу)
 *  NOT_FOUND        → 404 (ресурс не найден или неизвестный путь)
 *  CONFLICT         → 409 (конфликт состояния или дубликат)
 *  INTERNAL_ERROR   → 500 (любая непредвиденная ошибка; клиенту — только общее сообщение)
 */
export function centralErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let requestId = res.locals['requestId'] as string | undefined;
  if (!requestId) {
    requestId = req.header('x-request-id')?.trim() || uuidv4();
    res.locals['requestId'] = requestId;
  }
  if (!res.getHeader('X-Request-ID')) {
    res.setHeader('X-Request-ID', requestId);
  }

  // --- 1. Ошибки декларативной валидации (Zod) ---
  if (err instanceof ValidationRequestError || err instanceof ZodError) {
    const zodError = err instanceof ValidationRequestError ? err.zodError : err;
    const target: ValidationTarget = err instanceof ValidationRequestError ? err.target : 'body';
    const details = formatZodIssues(zodError, target);

    if (isMalformedBodyZodError(zodError, target)) {
      res.status(400).json(
        makeErrorResponse(
          'MALFORMED_JSON',
          'malformed JSON: unknown fields or invalid value types',
          requestId,
          details,
        ),
      );
      return;
    }

    res.status(400).json(
      makeErrorResponse('VALIDATION_ERROR', 'request validation failed', requestId, details),
    );
    return;
  }

  // --- 2. Синтаксически неверный JSON (express.json SyntaxError) ---
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json(
      makeErrorResponse('MALFORMED_JSON', 'request body contains invalid JSON', requestId),
    );
    return;
  }

  // --- 3. Ошибки предметной области и безопасности ---
  if (err instanceof ErrUnauthorized) {
    res.status(401).json(
      makeErrorResponse('UNAUTHORIZED', err.message, requestId),
    );
    return;
  }

  if (err instanceof ErrForbidden) {
    res.status(403).json(
      makeErrorResponse('FORBIDDEN', err.message, requestId),
    );
    return;
  }

  if (err instanceof ErrNotFound) {
    res.status(404).json(
      makeErrorResponse('NOT_FOUND', err.message, requestId),
    );
    return;
  }

  if (err instanceof ErrAlreadyExists || err instanceof ErrConflict) {
    res.status(409).json(
      makeErrorResponse('CONFLICT', err.message, requestId),
    );
    return;
  }

  if (err instanceof ErrInvalidInput || err instanceof AppError) {
    res.status(400).json(
      makeErrorResponse('INVALID_INPUT', err.message, requestId),
    );
    return;
  }

  // --- 4. Непредвиденные ошибки (500) ---
  // Клиент получает ТОЛЬКО общее сообщение и requestId.
  // Полный текст и стек вызовов пишутся в журнал сервера с тем же requestId.
  const internalMessage = err instanceof Error ? err.message : String(err);
  console.error(`[ERROR] [${requestId}] ${req.method} ${req.url}`, {
    message: internalMessage,
    stack: err instanceof Error ? err.stack : undefined,
  });

  res.status(500).json(
    makeErrorResponse(
      'INTERNAL_ERROR',
      'Internal server error',
      requestId,
    ),
  );
}
