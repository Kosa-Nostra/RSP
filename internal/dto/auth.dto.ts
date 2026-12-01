import { z } from 'zod';

/**
 * DTO и декларативные схемы валидации для аутентификации (ЛР9, А2, А3).
 *
 * Важно:
 *  - .strict() запрещает передачу лишних полей (например, "role": "admin" при регистрации).
 *  - UserResponseDTO никогда не содержит password или password_hash.
 */

export const RegisterSchema = z.object({
  email: z.string({
    error: (iss) => (iss.input === undefined ? 'email is required' : 'email must be a string'),
  })
    .trim()
    .toLowerCase()
    .pipe(z.email('email must be a valid email address'))
    .pipe(z.string().max(255, 'email must be at most 255 characters')),
  password: z.string({
    error: (iss) => (iss.input === undefined ? 'password is required' : 'password must be a string'),
  })
    .min(8, 'password must be at least 8 characters')
    .max(72, 'password must be at most 72 characters'),
  name: z
    .string({ error: 'name must be a string' })
    .trim()
    .min(1, 'name must not be empty')
    .max(255, 'name must be at most 255 characters')
    .optional(),
}).strict();

export const LoginSchema = z.object({
  email: z.string({
    error: (iss) => (iss.input === undefined ? 'email is required' : 'email must be a string'),
  })
    .trim()
    .toLowerCase()
    .pipe(z.email('email must be a valid email address'))
    .pipe(z.string().max(255, 'email must be at most 255 characters')),
  password: z.string({
    error: (iss) => (iss.input === undefined ? 'password is required' : 'password must be a string'),
  })
    .min(1, 'password must not be empty'),
}).strict();

export type RegisterDTO = z.infer<typeof RegisterSchema>;
export type LoginDTO = z.infer<typeof LoginSchema>;

/** Публичное представление пользователя в ответах API (без password и password_hash) */
export interface UserResponseDTO {
  id: string;
  email: string;
  name: string;
  role: string;
  created_at: string;
}

/** Ответ при успешном входе в систему */
export interface AuthResponseDTO {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}
