/**
 * DTOs (Data Transfer Objects) для слоя упражнений (ЛР7)
 *
 * DTO описывает формат JSON-запроса и JSON-ответа.
 * Доменная модель (Exercise) клиенту напрямую не передаётся:
 *  - в неё могут добавляться служебные поля в будущем
 *  - контракт API (OpenAPI) не должен зависеть от схемы БД
 */

// ---------------------------------------------------------------------------
// Запросы (входящие данные от клиента)
// ---------------------------------------------------------------------------

/** POST /api/v1/exercises — тело запроса */
export interface CreateExerciseDTO {
  name: string;
  muscle_group: string;
  movement_pattern: 'squat' | 'bench' | 'deadlift' | 'ohp' | 'row' | 'pull' | 'accessory';
  equipment: string;
}

/** PUT /api/v1/exercises/:id — тело запроса */
export interface UpdateExerciseDTO {
  name?: string;
  muscle_group?: string;
  movement_pattern?: 'squat' | 'bench' | 'deadlift' | 'ohp' | 'row' | 'pull' | 'accessory';
  equipment?: string;
}

// ---------------------------------------------------------------------------
// Ответы (что возвращается клиенту)
// ---------------------------------------------------------------------------

/** Представление упражнения в ответах API */
export interface ExerciseResponseDTO {
  id: string;
  name: string;
  muscle_group: string;
  movement_pattern: string;
  equipment: string;
  created_at: string; // ISO 8601
}
