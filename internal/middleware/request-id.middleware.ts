import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

/**
 * requestIdMiddleware — промежуточное ПО (middleware), присваивающее
 * каждому HTTP-запросу уникальный идентификатор (ЛР8, B7).
 *
 * Должно регистрироваться ДО accessLogMiddleware и express.json(),
 * чтобы все запросы, ошибки и access-логи содержали requestId.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.header('x-request-id')?.trim();
  const requestId = incomingId && incomingId.length > 0 ? incomingId : uuidv4();

  res.locals['requestId'] = requestId;
  res.setHeader('X-Request-ID', requestId);
  next();
}
