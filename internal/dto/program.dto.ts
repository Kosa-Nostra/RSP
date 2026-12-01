import { z } from 'zod';

/**
 * DTOs (Data Transfer Objects) и декларативные правила валидации для Program (ЛР7 + ЛР8)
 *
 * Правила описаны рядом с полями DTO и не слабее ограничений БД из ЛР5:
 *  - title:            VARCHAR(255) NOT NULL → строка, trim, min(1), max(255)
 *  - author_id:        UUID REFERENCES users → UUID | null (необязательно)
 *  - duration_weeks:   SMALLINT CHECK (1..52) → целое число от 1 до 52
 *  - days_per_week:    SMALLINT CHECK (1..7)  → целое число от 1 до 7
 *  - progression_type: VARCHAR(50) CHECK IN ('linear','undulating','block','conjugate')
 *  - is_public:        BOOLEAN NOT NULL DEFAULT false
 *
 * B2: Проверка связи двух полей — если is_public === true,
 * то должен быть указан author_id (публичная программа не может быть анонимной).
 */

export const PROGRESSION_TYPES = [
  'linear', 'undulating', 'block', 'conjugate',
] as const;

const requiredInt = (field: string) =>
  z.number({
    error: (iss) => (iss.input === undefined ? `${field} is required` : `${field} must be a number`),
  }).int(`${field} must be an integer`);

/** POST /api/v1/programs — декларативная схема и DTO запроса (B1, B2, B4) */
export const CreateProgramSchema = z.object({
  title: z.string({
    error: (iss) => (iss.input === undefined ? 'title is required' : 'title must be a string'),
  })
    .trim()
    .min(1, 'title must not be empty')
    .max(255, 'title must be at most 255 characters'),
  author_id: z
    .guid({ error: 'author_id must be a valid UUID' })
    .nullable()
    .optional(),
  duration_weeks: requiredInt('duration_weeks')
    .min(1, 'duration_weeks must be at least 1')
    .max(52, 'duration_weeks must be at most 52'),
  days_per_week: requiredInt('days_per_week')
    .min(1, 'days_per_week must be at least 1')
    .max(7, 'days_per_week must be at most 7'),
  progression_type: z
    .enum(PROGRESSION_TYPES, {
      error: `progression_type must be one of: ${PROGRESSION_TYPES.join(', ')}`,
    })
    .default('linear'),
  is_public: z
    .boolean({ error: 'is_public must be a boolean' })
    .default(false),
})
  .strict() // B4: запрет неизвестных полей
  .refine(
    // B2: Проверка связи двух полей: публичная программа обязана иметь author_id
    // (в ЛР9 если author_id не передан, он подставляется из JWT-токена; явный null запрещён)
    (data) => !(data.is_public === true && data.author_id === null),
    {
      message: 'A public program must have an author_id specified',
      path: ['author_id'],
    },
  );

/** PUT /api/v1/programs/:id — декларативная схема и DTO запроса (B1, B4) */
export const UpdateProgramSchema = z.object({
  title: z
    .string({ error: 'title must be a string' })
    .trim()
    .min(1, 'title must not be empty')
    .max(255, 'title must be at most 255 characters')
    .optional(),
  duration_weeks: z
    .number({ error: 'duration_weeks must be a number' })
    .int('duration_weeks must be an integer')
    .min(1, 'duration_weeks must be at least 1')
    .max(52, 'duration_weeks must be at most 52')
    .optional(),
  days_per_week: z
    .number({ error: 'days_per_week must be a number' })
    .int('days_per_week must be an integer')
    .min(1, 'days_per_week must be at least 1')
    .max(7, 'days_per_week must be at most 7')
    .optional(),
  progression_type: z
    .enum(PROGRESSION_TYPES, {
      error: `progression_type must be one of: ${PROGRESSION_TYPES.join(', ')}`,
    })
    .optional(),
  is_public: z
    .boolean({ error: 'is_public must be a boolean' })
    .optional(),
})
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: 'at least one field must be provided for update' },
  );

export type CreateProgramDTO = z.infer<typeof CreateProgramSchema>;
export type UpdateProgramDTO = z.infer<typeof UpdateProgramSchema>;

/** Представление тренировочной программы в ответах API */
export interface ProgramResponseDTO {
  id: string;
  title: string;
  author_id: string | null;
  duration_weeks: number;
  days_per_week: number;
  progression_type: string;
  is_public: boolean;
  created_at: string; // ISO 8601
}
