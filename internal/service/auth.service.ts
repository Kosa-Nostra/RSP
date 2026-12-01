import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { IUserRepository } from '../repository/repository.js';
import type { User, UserPublic } from '../domain/user.js';
import { ErrAlreadyExists, ErrConflict, ErrNotFound, ErrUnauthorized } from '../domain/errors.js';

export interface AuthUserClaims {
  userId: string;
  role: User['role'];
}

export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthTokenResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface ITokenService {
  sign(userId: string, role: User['role']): string;
  verify(token: string): AuthUserClaims;
  readonly ttlSeconds: number;
}

export interface IAuthService {
  register(input: RegisterInput): Promise<UserPublic>;
  login(input: LoginInput): Promise<AuthTokenResult>;
}

const VALID_ROLES: ReadonlySet<string> = new Set(['user', 'athlete', 'coach', 'admin']);

/**
 * JwtTokenService — выпуск и проверка подписанных JWT (HS256) (ЛР9, А1, А3, А4).
 */
export class JwtTokenService implements ITokenService {
  constructor(
    private readonly secret: string,
    public readonly ttlSeconds: number,
  ) {
    if (!secret || secret.trim().length === 0) {
      throw new Error('JwtTokenService requires a non-empty secret');
    }
  }

  sign(userId: string, role: User['role']): string {
    return jwt.sign({ role }, this.secret, {
      algorithm: 'HS256',
      subject: userId,
      expiresIn: this.ttlSeconds,
    });
  }

  verify(token: string): AuthUserClaims {
    try {
      const payload = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
      });
      if (typeof payload === 'string' || !payload.sub || typeof payload['role'] !== 'string') {
        throw new ErrUnauthorized('invalid or expired token');
      }
      if (!VALID_ROLES.has(payload['role'])) {
        throw new ErrUnauthorized('invalid or expired token');
      }
      return {
        userId: payload.sub,
        role: payload['role'] as User['role'],
      };
    } catch (err) {
      if (err instanceof ErrUnauthorized) throw err;
      throw new ErrUnauthorized('invalid or expired token');
    }
  }
}

/**
 * AuthService — регистрация и аутентификация пользователей (ЛР9, А2, А3).
 *
 * Пароли хэшируются с помощью bcrypt (соль генерируется автоматически).
 * При неудачном входе возвращается единое сообщение без раскрытия наличия email.
 */
export class AuthService implements IAuthService {
  private static readonly BCRYPT_ROUNDS = 10;
  private static readonly INVALID_CREDENTIALS_MSG = 'invalid email or password';

  constructor(
    private readonly users: IUserRepository,
    private readonly tokens: ITokenService,
  ) {}

  async register(input: RegisterInput): Promise<UserPublic> {
    const email = input.email.trim().toLowerCase();

    try {
      await this.users.getByEmail(email);
      // Пользователь с таким email уже существует
      throw new ErrConflict('email is already registered');
    } catch (err) {
      if (err instanceof ErrConflict) throw err;
      if (!(err instanceof ErrNotFound)) throw err;
    }

    const passwordHash = await bcrypt.hash(input.password, AuthService.BCRYPT_ROUNDS);
    const derivedName = input.name?.trim() || email.split('@')[0] || 'User';

    try {
      const created = await this.users.create({
        email,
        passwordHash,
        name: derivedName,
        role: 'user',
        experience: 'beginner',
      });

      const { passwordHash: _omitted, ...publicUser } = created;
      return publicUser;
    } catch (err) {
      if (err instanceof ErrAlreadyExists) {
        throw new ErrConflict('email is already registered');
      }
      throw err;
    }
  }

  async login(input: LoginInput): Promise<AuthTokenResult> {
    const email = input.email.trim().toLowerCase();

    let user: User;
    try {
      user = await this.users.getByEmail(email);
    } catch (err) {
      if (err instanceof ErrNotFound) {
        throw new ErrUnauthorized(AuthService.INVALID_CREDENTIALS_MSG);
      }
      throw err;
    }

    const matches = await bcrypt.compare(input.password, user.passwordHash);
    if (!matches) {
      throw new ErrUnauthorized(AuthService.INVALID_CREDENTIALS_MSG);
    }

    const accessToken = this.tokens.sign(user.id, user.role);
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.tokens.ttlSeconds,
    };
  }
}
