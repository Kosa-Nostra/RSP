import { Request, Response, NextFunction } from 'express';
import type { IAuthService } from '../service/auth.service.js';
import type { UserPublic } from '../domain/user.js';
import type { AuthResponseDTO, UserResponseDTO } from '../dto/auth.dto.js';

/**
 * AuthController — Transport / HTTP Layer для аутентификации (ЛР9, А2, А3).
 */
export class AuthController {
  constructor(private readonly service: IAuthService) {}

  // POST /api/v1/auth/register
  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.service.register({
        email: req.body.email,
        password: req.body.password,
        name: req.body.name,
      });
      res.status(201).json(toUserResponseDTO(user));
    } catch (err) {
      next(err);
    }
  };

  // POST /api/v1/auth/login
  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result: AuthResponseDTO = await this.service.login({
        email: req.body.email,
        password: req.body.password,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}

function toUserResponseDTO(user: UserPublic): UserResponseDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    created_at: user.createdAt instanceof Date
      ? user.createdAt.toISOString()
      : String(user.createdAt),
  };
}
