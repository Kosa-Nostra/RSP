import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import type { IUserRepository, ListOptions } from '../repository.js';
import type { User, CreateUserInput } from '../../domain/user.js';
import { ErrNotFound } from '../../domain/errors.js';
import { mapDbError } from './db.js';

/**
 * PostgreSQL-реализация IUserRepository.
 *
 * Ключевые принципы (из ЛР6):
 * 1. Только параметризованные запросы ($1, $2...) — защита от SQL-инъекций.
 * 2. Явный список столбцов вместо SELECT *.
 * 3. ORDER BY + LIMIT в List — предсказуемый результат, нет дублирования страниц.
 * 4. RETURNING при INSERT — id и created_at генерирует СУБД.
 * 5. rowCount === 0 в DELETE → ErrNotFound.
 * 6. Ошибки СУБД конвертируются в доменные ошибки через mapDbError().
 */
export class UserRepository implements IUserRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: CreateUserInput): Promise<User> {
    const id = uuidv4();
    const sql = `
      INSERT INTO users (id, email, password_hash, name, role, bodyweight_kg, experience)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, email, password_hash, name, role, bodyweight_kg, experience, created_at
    `;
    try {
      const { rows } = await this.pool.query(sql, [
        id,
        input.email,
        input.passwordHash,
        input.name,
        input.role,
        input.bodweightKg ?? null,
        input.experience,
      ]);
      return mapRow(rows[0]);
    } catch (err) {
      throw mapDbError(err);
    }
  }

  async getById(id: string): Promise<User> {
    const sql = `
      SELECT id, email, password_hash, name, role, bodyweight_kg, experience, created_at
      FROM users
      WHERE id = $1
    `;
    try {
      const { rows } = await this.pool.query(sql, [id]);
      if (rows.length === 0) throw new ErrNotFound('User');
      return mapRow(rows[0]);
    } catch (err) {
      if (err instanceof ErrNotFound) throw err;
      throw mapDbError(err);
    }
  }

  async getByEmail(email: string): Promise<User> {
    // Параметризованный запрос ($1) полностью защищает от SQL-инъекций:
    // значение email НИКОГДА не вставляется в строку запроса напрямую.
    const sql = `
      SELECT id, email, password_hash, name, role, bodyweight_kg, experience, created_at
      FROM users
      WHERE email = $1
    `;
    try {
      const { rows } = await this.pool.query(sql, [email]);
      if (rows.length === 0) throw new ErrNotFound('User');
      return mapRow(rows[0]);
    } catch (err) {
      if (err instanceof ErrNotFound) throw err;
      throw mapDbError(err);
    }
  }

  async list({ limit, offset }: ListOptions): Promise<User[]> {
    // ORDER BY created_at DESC, id — уникальная и стабильная сортировка.
    // Без ORDER BY LIMIT/OFFSET не гарантирует последовательных страниц.
    const sql = `
      SELECT id, email, password_hash, name, role, bodyweight_kg, experience, created_at
      FROM users
      ORDER BY created_at DESC, id
      LIMIT $1 OFFSET $2
    `;
    const { rows } = await this.pool.query(sql, [limit, offset]);
    return rows.map(mapRow);
  }

  async delete(id: string): Promise<void> {
    const sql = 'DELETE FROM users WHERE id = $1';
    try {
      const result = await this.pool.query(sql, [id]);
      // Проверяем число затронутых строк — если 0, записи не существовало
      if (result.rowCount === 0) throw new ErrNotFound('User');
    } catch (err) {
      if (err instanceof ErrNotFound) throw err;
      throw mapDbError(err);
    }
  }
}

// ---------------------------------------------------------------------------
// Маппинг строки БД → доменная модель (snake_case → camelCase)
// ---------------------------------------------------------------------------
function mapRow(row: Record<string, unknown>): User {
  return {
    id: row['id'] as string,
    email: row['email'] as string,
    passwordHash: row['password_hash'] as string,
    name: row['name'] as string,
    role: row['role'] as User['role'],
    bodweightKg: row['bodyweight_kg'] != null ? Number(row['bodyweight_kg']) : undefined,
    experience: row['experience'] as User['experience'],
    createdAt: row['created_at'] as Date,
  };
}
