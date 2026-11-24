import { Request, Response, NextFunction } from 'express';
import { ZodError, type ZodType } from 'zod';

export type ValidationTarget = 'body' | 'query' | 'params';

/**
 * Ошибка валидации с указанием источника данных (body / query / params),
 * чтобы centralErrorHandler мог отличить ошибки тела (неизвестные поля / типы → MALFORMED_JSON)
 * от ошибок правил валидации DTO/параметров (→ VALIDATION_ERROR).
 */
export class ValidationRequestError extends Error {
  constructor(
    public readonly zodError: ZodError,
    public readonly target: ValidationTarget,
  ) {
    super('Validation failed');
    this.name = 'ValidationRequestError';
  }
}

/**
 * validate — фабрика middleware для декларативной Zod-валидации (ЛР8, B1-B4).
 */
export function validate(schema: ZodType, target: ValidationTarget) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const raw = target === 'body' && req.body === undefined ? {} : req[target];
    const result = schema.safeParse(raw, { reportInput: true });

    if (!result.success) {
      next(new ValidationRequestError(result.error, target));
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (req as any)[target] = result.data;
    next();
  };
}
