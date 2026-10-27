/**
 * Интеграционные тесты репозиториев (ЛР6)
 * Запускаются против реального PostgreSQL (тестовая БД из .env)
 *
 * Команда запуска:
 *   npm test
 *
 * Требования перед запуском:
 *   1. PostgreSQL запущен (локально или docker compose up db)
 *   2. Миграции применены (npm run migrate:up или docker compose up migrate)
 *   3. Переменные DB_* заданы в .env
 *
 * Покрытые сценарии (не менее 5, как требует ЛР6):
 *  1. Создание и чтение пользователя (id и created_at заполняются СУБД)
 *  2. Чтение несуществующего пользователя → ErrNotFound
 *  3. Повторное создание с тем же email → ErrAlreadyExists
 *  4. Постраничная выборка: list({limit:2, offset:0}) возвращает не более 2 записей
 *  5. Удаление и последующее чтение → ErrNotFound
 *  6. SQL-инъекция в getByEmail → ErrNotFound (данные не раскрываются)
 *  7. Создание и чтение упражнения (второй репозиторий)
 *  8. Update упражнения: поле изменяется, остальные остаются
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';
import dotenv from 'dotenv';
import { UserRepository } from './user_repo.js';
import { ExerciseRepository } from './exercise_repo.js';
import { ErrNotFound, ErrAlreadyExists } from '../../domain/errors.js';
import type { CreateUserInput } from '../../domain/user.js';
import type { CreateExerciseInput } from '../../domain/exercise.js';

dotenv.config();

// ---------------------------------------------------------------------------
// Инициализация пула соединений для тестовой БД
// ---------------------------------------------------------------------------
let pool: Pool;

beforeAll(() => {
  const connStr =
    process.env.TEST_DATABASE_URL ||
    `postgresql://${process.env.DB_USER}:${process.env.DB_PASSWORD}@${process.env.DB_HOST ?? 'localhost'}:${process.env.DB_PORT ?? 5432}/${process.env.DB_NAME}`;

  pool = new Pool({ connectionString: connStr, max: 3 });
});

afterAll(async () => {
  // Очистка тестовых данных чтобы тесты были идемпотентны
  await pool.query("DELETE FROM users WHERE email LIKE '%@test.local'");
  await pool.query("DELETE FROM exercises WHERE name LIKE 'TEST_%'");
  await pool.end();
});

// ---------------------------------------------------------------------------
// Тесты UserRepository
// ---------------------------------------------------------------------------
describe('UserRepository', () => {
  let userRepo: UserRepository;

  beforeAll(() => {
    userRepo = new UserRepository(pool);
  });

  const testUserInput = (): CreateUserInput => ({
    email: `athlete_${Date.now()}@test.local`,
    passwordHash: '$2b$10$testhashedpassword',
    name: 'Test Athlete',
    role: 'athlete',
    experience: 'beginner',
  });

  // --- Сценарий 1: Создание и чтение ---
  it('Сценарий 1: create → getById возвращает корректные данные', async () => {
    const input = testUserInput();
    const created = await userRepo.create(input);

    expect(created.id).toBeTruthy();            // id сгенерирован
    expect(created.email).toBe(input.email);
    expect(created.createdAt).toBeInstanceOf(Date); // СУБД заполнила created_at

    const fetched = await userRepo.getById(created.id);
    expect(fetched.id).toBe(created.id);
    expect(fetched.email).toBe(input.email);
    // Хеш пароля хранится, но не должен отдаваться в JSON (проверяется тегом json:"-")
    expect(fetched.passwordHash).toBe(input.passwordHash);
  });

  // --- Сценарий 2: Чтение несуществующего ID ---
  it('Сценарий 2: getById несуществующего ID → ErrNotFound', async () => {
    await expect(
      userRepo.getById('00000000-0000-0000-0000-000000000000'),
    ).rejects.toBeInstanceOf(ErrNotFound);
  });

  // --- Сценарий 3: Нарушение уникальности email ---
  it('Сценарий 3: повторный create с тем же email → ErrAlreadyExists', async () => {
    const input = testUserInput();
    await userRepo.create(input);
    await expect(userRepo.create(input)).rejects.toBeInstanceOf(ErrAlreadyExists);
  });

  // --- Сценарий 4: Постраничная выборка ---
  it('Сценарий 4: list с limit=2 возвращает не более 2 записей', async () => {
    // Создаём 3 тестовых пользователя
    for (let i = 0; i < 3; i++) {
      await userRepo.create(testUserInput());
    }
    const page = await userRepo.list({ limit: 2, offset: 0 });
    expect(page.length).toBeLessThanOrEqual(2);
  });

  // --- Сценарий 5: Удаление и последующее чтение ---
  it('Сценарий 5: delete → последующий getById → ErrNotFound', async () => {
    const user = await userRepo.create(testUserInput());
    await userRepo.delete(user.id);
    await expect(userRepo.getById(user.id)).rejects.toBeInstanceOf(ErrNotFound);
  });

  // --- Сценарий 6: SQL-инъекция в getByEmail ---
  it('Сценарий 6: SQL-инъекция в getByEmail → ErrNotFound (данные не раскрываются)', async () => {
    // Попытка SQL-инъекции: злоумышленник передаёт строку, которая
    // при конкатенации сломала бы запрос: " ' OR 1=1 --"
    // Параметризованный запрос ($1) обрабатывает её как обычную строку.
    await expect(
      userRepo.getByEmail("' OR 1=1 --"),
    ).rejects.toBeInstanceOf(ErrNotFound);
  });
});

// ---------------------------------------------------------------------------
// Тесты ExerciseRepository
// ---------------------------------------------------------------------------
describe('ExerciseRepository', () => {
  let exerciseRepo: ExerciseRepository;

  beforeAll(() => {
    exerciseRepo = new ExerciseRepository(pool);
  });

  const testExInput = (): CreateExerciseInput => ({
    name: `TEST_${Date.now()}_Squat`,
    muscleGroup: 'quadriceps',
    movementPattern: 'squat',
    equipment: 'barbell',
  });

  // --- Сценарий 7: Создание и чтение упражнения ---
  it('Сценарий 7: create exercise → getById возвращает корректные данные', async () => {
    const input = testExInput();
    const created = await exerciseRepo.create(input);

    expect(created.id).toBeTruthy();
    expect(created.name).toBe(input.name);
    expect(created.createdAt).toBeInstanceOf(Date);

    const fetched = await exerciseRepo.getById(created.id);
    expect(fetched.muscleGroup).toBe('quadriceps');
  });

  // --- Сценарий 8: Update ---
  it('Сценарий 8: update exercise — изменённое поле обновляется, остальные сохраняются', async () => {
    const created = await exerciseRepo.create(testExInput());
    const updated = await exerciseRepo.update(created.id, { muscleGroup: 'glutes' });

    expect(updated.muscleGroup).toBe('glutes');
    expect(updated.name).toBe(created.name);     // остальные поля не изменились
    expect(updated.equipment).toBe(created.equipment);
  });
});
