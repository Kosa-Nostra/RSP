import { Request, Response, NextFunction } from 'express';
import {
  ErrNotFound,
  ErrAlreadyExists,
  ErrConflict,
  ErrInvalidInput,
  AppError,
} from '../domain/errors.js';

/**
 * centralErrorHandler — единственное место в программе, где ошибки
 * предметной области преобразуются в коды состояния HTTP (ЛР7, T6).
 *
 * Таблица маппинга (согласно ЛР7, Таблица 2):
 *
 *  Ситуация                      | Ошибка            | HTTP-статус
 *  ------------------------------|-------------------|--------------------
 *  Ресурс создан                 | —                 | 201 Created + Location
 *  Успешное чтение/изменение     | —                 | 200 OK
 *  Успешное удаление             | —                 | 204 No Content
 *  Нарушение бизнес-правила      | ErrInvalidInput   | 400 Bad Request
 *  Ресурс не найден              | ErrNotFound       | 404 Not Found
 *  Дубликат / уже занято         | ErrAlreadyExists  | 409 Conflict
 *  Конфликт состояния            | ErrConflict       | 409 Conflict
 *  Любая непредвиденная ошибка   | —                 | 500 Internal Server Error
 *
 * Это middleware Express с четырьмя параметрами — Express распознаёт
 * его как обработчик ошибок по наличию параметра `err` первым.
 */
export function centralErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // --- Ошибки предметной области ---
  if (err instanceof ErrNotFound) {
    res.status(404).json({ error: err.message, code: err.code });
    return;
  }

  if (err instanceof ErrAlreadyExists) {
    res.status(409).json({ error: err.message, code: err.code });
    return;
  }

  if (err instanceof ErrConflict) {
    res.status(409).json({ error: err.message, code: err.code });
    return;
  }

  if (err instanceof ErrInvalidInput) {
    res.status(400).json({ error: err.message, code: err.code });
    return;
  }

  // Прочие AppError (расширяемость на будущее)
  if (err instanceof AppError) {
    res.status(400).json({ error: err.message, code: err.code });
    return;
  }

  // --- Непредвиденные ошибки (500) ---
  const message = err instanceof Error ? err.message : 'Internal server error';
  console.error('[Error]', err);
  res.status(500).json({ error: message, code: 'INTERNAL_ERROR' });
}
