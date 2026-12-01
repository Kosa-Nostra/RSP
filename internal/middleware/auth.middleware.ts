import { Request, Response, NextFunction } from 'express';
import type { ITokenService, AuthUserClaims } from '../service/auth.service.js';
import type { User } from '../domain/user.js';
import { ErrForbidden, ErrUnauthorized } from '../domain/errors.js';

const CURRENT_USER_KEY = 'currentUser';

/**
 * Извлекает данные аутентифицированного пользователя из контекста ответа Express.
 */
export function getCurrentUser(res: Response): AuthUserClaims {
  const user = res.locals[CURRENT_USER_KEY] as AuthUserClaims | undefined;
  if (!user) {
    throw new ErrUnauthorized('authentication required');
  }
  return user;
}

/**
 * requireAuth — middleware проверки заголовка Authorization: Bearer <token> (ЛР9, А4, А5).
 * При отсутствии, неверном формате, неверной подписи или истечении токена → 401 UNAUTHORIZED.
 */
export function requireAuth(tokenService: ITokenService) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new ErrUnauthorized('missing or invalid authorization header'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new ErrUnauthorized('missing or invalid authorization token'));
      return;
    }

    try {
      const claims = tokenService.verify(token);
      res.locals[CURRENT_USER_KEY] = claims;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * requireRole — middleware проверки ролевой модели доступа RBAC (ЛР9, А6).
 * При недостаточной роли → 403 FORBIDDEN.
 */
export function requireRole(...allowedRoles: Array<User['role']>) {
  const allowed = new Set<string>(allowedRoles);

  return (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals[CURRENT_USER_KEY] as AuthUserClaims | undefined;
    if (!user) {
      next(new ErrUnauthorized('authentication required'));
      return;
    }

    if (!allowed.has(user.role)) {
      next(new ErrForbidden('insufficient permissions for this operation'));
      return;
    }

    next();
  };
}
