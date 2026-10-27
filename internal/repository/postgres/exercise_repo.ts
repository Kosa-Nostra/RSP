import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import type { IExerciseRepository, ListOptions } from '../repository.js';
import type { Exercise, CreateExerciseInput } from '../../domain/exercise.js';
import { ErrNotFound } from '../../domain/errors.js';
import { mapDbError } from './db.js';

/**
 * PostgreSQL-реализация IExerciseRepository.
 * Реализует методы Create, GetByID, List, Update, Delete.
 */
export class ExerciseRepository implements IExerciseRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: CreateExerciseInput): Promise<Exercise> {
    const id = uuidv4();
    const sql = `
      INSERT INTO exercises (id, name, muscle_group, movement_pattern, equipment)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, name, muscle_group, movement_pattern, equipment, created_at
    `;
    try {
      const { rows } = await this.pool.query(sql, [
        id,
        input.name,
        input.muscleGroup,
        input.movementPattern,
        input.equipment,
      ]);
      return mapRow(rows[0]);
    } catch (err) {
      throw mapDbError(err);
    }
  }

  async getById(id: string): Promise<Exercise> {
    const sql = `
      SELECT id, name, muscle_group, movement_pattern, equipment, created_at
      FROM exercises WHERE id = $1
    `;
    try {
      const { rows } = await this.pool.query(sql, [id]);
      if (rows.length === 0) throw new ErrNotFound('Exercise');
      return mapRow(rows[0]);
    } catch (err) {
      if (err instanceof ErrNotFound) throw err;
      throw mapDbError(err);
    }
  }

  async list({ limit, offset }: ListOptions): Promise<Exercise[]> {
    const sql = `
      SELECT id, name, muscle_group, movement_pattern, equipment, created_at
      FROM exercises
      ORDER BY name ASC, id
      LIMIT $1 OFFSET $2
    `;
    const { rows } = await this.pool.query(sql, [limit, offset]);
    return rows.map(mapRow);
  }

  async update(id: string, input: Partial<CreateExerciseInput>): Promise<Exercise> {
    // Получаем текущую запись для заполнения незаданных полей
    const current = await this.getById(id);
    const sql = `
      UPDATE exercises
      SET name            = $2,
          muscle_group    = $3,
          movement_pattern = $4,
          equipment       = $5
      WHERE id = $1
      RETURNING id, name, muscle_group, movement_pattern, equipment, created_at
    `;
    try {
      const { rows, rowCount } = await this.pool.query(sql, [
        id,
        input.name ?? current.name,
        input.muscleGroup ?? current.muscleGroup,
        input.movementPattern ?? current.movementPattern,
        input.equipment ?? current.equipment,
      ]);
      if (rowCount === 0) throw new ErrNotFound('Exercise');
      return mapRow(rows[0]);
    } catch (err) {
      if (err instanceof ErrNotFound) throw err;
      throw mapDbError(err);
    }
  }

  async delete(id: string): Promise<void> {
    const result = await this.pool.query('DELETE FROM exercises WHERE id = $1', [id]);
    if (result.rowCount === 0) throw new ErrNotFound('Exercise');
  }
}

function mapRow(row: Record<string, unknown>): Exercise {
  return {
    id: row['id'] as string,
    name: row['name'] as string,
    muscleGroup: row['muscle_group'] as string,
    movementPattern: row['movement_pattern'] as Exercise['movementPattern'],
    equipment: row['equipment'] as string,
    createdAt: row['created_at'] as Date,
  };
}
