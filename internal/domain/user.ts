/**
 * Domain Layer: доменная модель пользователя (атлета)
 */
export interface User {
  id: string;
  email: string;
  /** Хеш пароля. Никогда не сериализуется в JSON-ответ (json:"-" в Go) */
  passwordHash: string;
  name: string;
  role: 'user' | 'athlete' | 'coach' | 'admin';
  bodweightKg?: number;
  experience: 'beginner' | 'intermediate' | 'advanced' | 'elite';
  createdAt: Date;
}

/** DTO для создания пользователя (без id и createdAt — их генерирует СУБД) */
export type CreateUserInput = Omit<User, 'id' | 'createdAt'>;

/** Публичное представление пользователя (без хеша пароля) */
export type UserPublic = Omit<User, 'passwordHash'>;
