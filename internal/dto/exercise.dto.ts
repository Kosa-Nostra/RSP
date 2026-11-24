import { z } from 'zod';

/**
 * DTOs (Data Transfer Objects) и декларативные правила валидации для Exercise (ЛР7 + ЛР8)
 *
 * Правила описаны рядом с полями DTO и не слабее ограничений БД из ЛР5:
 *  - name:             VARCHAR(255) NOT NULL → строка, trim, min(1), max(255)
 *  - muscle_group:     VARCHAR(100) NOT NULL → строка, trim, min(1), max(100)
 *  - movement_pattern: VARCHAR(50) NOT NULL CHECK IN (...) → enum
 *  - equipment:        VARCHAR(100) NOT NULL DEFAULT 'barbell' → строка, trim, min(1), max(100)
 */

export const MOVEMENT_PATTERNS = [
  'squat', 'bench', 'deadlift', 'ohp', 'row', 'pull', 'accessory',
] as const;

const requiredString = (field: string) =>
  z.string({
    error: (iss) => (iss.input === undefined ? `${field} is required` : `${field} must be a string`),
  });

/** POST /api/v1/exercises — декларативная схема и DTO запроса (B1, B4) */
export const CreateExerciseSchema = z.object({
  name: requiredString('name')
    .trim()
    .min(1, 'name must not be empty')
    .max(255, 'name must be at most 255 characters'),
  muscle_group: requiredString('muscle_group')
    .trim()
    .min(1, 'muscle_group must not be empty')
    .max(100, 'muscle_group must be at most 100 characters'),
  movement_pattern: z.enum(MOVEMENT_PATTERNS, {
    error: (iss) =>
      iss.input === undefined
        ? 'movement_pattern is required'
        : `movement_pattern must be one of: ${MOVEMENT_PATTERNS.join(', ')}`,
  }),
  equipment: z
    .string({ error: 'equipment must be a string' })
    .trim()
    .min(1, 'equipment must not be empty')
    .max(100, 'equipment must be at most 100 characters')
    .default('barbell'),
}).strict(); // B4: запрет неизвестных полей (защита от массового присваивания)

/** PUT /api/v1/exercises/:id — декларативная схема и DTO запроса (B1, B4) */
export const UpdateExerciseSchema = z.object({
  name: z
    .string({ error: 'name must be a string' })
    .trim()
    .min(1, 'name must not be empty')
    .max(255, 'name must be at most 255 characters')
    .optional(),
  muscle_group: z
    .string({ error: 'muscle_group must be a string' })
    .trim()
    .min(1, 'muscle_group must not be empty')
    .max(100, 'muscle_group must be at most 100 characters')
    .optional(),
  movement_pattern: z.enum(MOVEMENT_PATTERNS, {
    error: `movement_pattern must be one of: ${MOVEMENT_PATTERNS.join(', ')}`,
  }).optional(),
  equipment: z
    .string({ error: 'equipment must be a string' })
    .trim()
    .min(1, 'equipment must not be empty')
    .max(100, 'equipment must be at most 100 characters')
    .optional(),
})
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: 'at least one field must be provided for update' },
  );

export type CreateExerciseDTO = z.infer<typeof CreateExerciseSchema>;
export type UpdateExerciseDTO = z.infer<typeof UpdateExerciseSchema>;

/** Представление упражнения в ответах API */
export interface ExerciseResponseDTO {
  id: string;
  name: string;
  muscle_group: string;
  movement_pattern: string;
  equipment: string;
  created_at: string; // ISO 8601
}
