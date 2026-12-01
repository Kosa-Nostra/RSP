import { Request, Response, NextFunction } from 'express';
import type { AuthUserClaims } from '../service/auth.service.js';

export interface AccessLogEntry {
  timestamp: string;
  requestId: string;
  method: string;
  path: string;
  status: number;
  latency_ms: number;
  userId: string | null;
}

/**
 * accessLogMiddleware — структурированное журналирование HTTP-запросов (ЛР10, Ф2).
 *
 * Регистрируется сразу после requestIdMiddleware.
 * Фиксирует requestId, HTTP-метод, URI, код ответа, время выполнения (мс)
 * и userId (если запрос аутентифицирован).
 * Заголовок Authorization, токены, пароли и тело запроса в логи НЕ попадают.
 */
export function accessLogMiddleware(req: Request, res: Response, next: NextFunction): void {
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
    const currentUser = res.locals['currentUser'] as AuthUserClaims | undefined;

    const entry: AccessLogEntry = {
      timestamp: new Date().toISOString(),
      requestId: (res.locals['requestId'] as string | undefined) ?? 'unknown',
      method: req.method,
      path: req.originalUrl || req.url,
      status: res.statusCode,
      latency_ms: Math.round(durationMs * 100) / 100,
      userId: currentUser?.userId ?? null,
    };

    console.log(JSON.stringify(entry));
  });

  next();
}
