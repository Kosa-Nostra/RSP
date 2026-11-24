/**
 * DTOs (Data Transfer Objects) для слоя тренировочных программ (ЛР7)
 *
 * DTO описывает формат JSON-запроса и JSON-ответа.
 * Доменная модель (Program) клиенту напрямую не передаётся.
 */

// ---------------------------------------------------------------------------
// Запросы (входящие данные от клиента)
// ---------------------------------------------------------------------------

/** POST /api/v1/programs — тело запроса */
export interface CreateProgramDTO {
  title: string;
  author_id?: string | null;
  duration_weeks: number;
  days_per_week: number;
  progression_type?: 'linear' | 'undulating' | 'block' | 'conjugate';
  is_public?: boolean;
}

/** PUT /api/v1/programs/:id — тело запроса */
export interface UpdateProgramDTO {
  title?: string;
  duration_weeks?: number;
  days_per_week?: number;
  progression_type?: 'linear' | 'undulating' | 'block' | 'conjugate';
  is_public?: boolean;
}

// ---------------------------------------------------------------------------
// Ответы (что возвращается клиенту)
// ---------------------------------------------------------------------------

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
