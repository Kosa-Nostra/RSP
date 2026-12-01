import type { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import type { IProgramRepository, ListOptions } from '../repository.js';
import type { Program, CreateProgramInput } from '../../domain/program.js';
import { ErrNotFound } from '../../domain/errors.js';
import { mapDbError } from './db.js';

/**
 * PostgreSQL-реализация IProgramRepository.
 */
export class ProgramRepository implements IProgramRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: CreateProgramInput): Promise<Program> {
    const id = uuidv4();
    const sql = `
      INSERT INTO programs (id, title, author_id, duration_weeks, days_per_week, progression_type, is_public)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, title, author_id, duration_weeks, days_per_week, progression_type, is_public, created_at
    `;
    try {
      const { rows } = await this.pool.query(sql, [
        id,
        input.title,
        input.authorId ?? null,
        input.durationWeeks,
        input.daysPerWeek,
        input.progressionType,
        input.isPublic,
      ]);
      return mapRow(rows[0]);
    } catch (err) {
      throw mapDbError(err);
    }
  }

  async getById(id: string): Promise<Program> {
    const sql = `
      SELECT id, title, author_id, duration_weeks, days_per_week, progression_type, is_public, created_at
      FROM programs WHERE id = $1
    `;
    const { rows } = await this.pool.query(sql, [id]);
    if (rows.length === 0) throw new ErrNotFound('Program');
    return mapRow(rows[0]);
  }

  async list({ limit, offset, visibleToUserId }: ListOptions): Promise<Program[]> {
    if (visibleToUserId) {
      const sql = `
        SELECT id, title, author_id, duration_weeks, days_per_week, progression_type, is_public, created_at
        FROM programs
        WHERE is_public = true OR author_id = $3
        ORDER BY created_at DESC, id
        LIMIT $1 OFFSET $2
      `;
      const { rows } = await this.pool.query(sql, [limit, offset, visibleToUserId]);
      return rows.map(mapRow);
    }

    const sql = `
      SELECT id, title, author_id, duration_weeks, days_per_week, progression_type, is_public, created_at
      FROM programs
      ORDER BY created_at DESC, id
      LIMIT $1 OFFSET $2
    `;
    const { rows } = await this.pool.query(sql, [limit, offset]);
    return rows.map(mapRow);
  }

  async update(id: string, input: Partial<CreateProgramInput>): Promise<Program> {
    const current = await this.getById(id);
    const sql = `
      UPDATE programs
      SET title = $2, duration_weeks = $3, days_per_week = $4,
          progression_type = $5, is_public = $6
      WHERE id = $1
      RETURNING id, title, author_id, duration_weeks, days_per_week, progression_type, is_public, created_at
    `;
    try {
      const { rows, rowCount } = await this.pool.query(sql, [
        id,
        input.title ?? current.title,
        input.durationWeeks ?? current.durationWeeks,
        input.daysPerWeek ?? current.daysPerWeek,
        input.progressionType ?? current.progressionType,
        input.isPublic ?? current.isPublic,
      ]);
      if (rowCount === 0) throw new ErrNotFound('Program');
      return mapRow(rows[0]);
    } catch (err) {
      if (err instanceof ErrNotFound) throw err;
      throw mapDbError(err);
    }
  }

  async delete(id: string): Promise<void> {
    const result = await this.pool.query('DELETE FROM programs WHERE id = $1', [id]);
    if (result.rowCount === 0) throw new ErrNotFound('Program');
  }
}

function mapRow(row: Record<string, unknown>): Program {
  return {
    id: row['id'] as string,
    title: row['title'] as string,
    authorId: (row['author_id'] as string | null) ?? null,
    durationWeeks: Number(row['duration_weeks']),
    daysPerWeek: Number(row['days_per_week']),
    progressionType: row['progression_type'] as Program['progressionType'],
    isPublic: row['is_public'] as boolean,
    createdAt: row['created_at'] as Date,
  };
}
