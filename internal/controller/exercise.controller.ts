import { Request, Response, NextFunction } from 'express';
import type { IExerciseService } from '../service/exercise.service.js';
import type { Exercise } from '../domain/exercise.js';
import type {
  CreateExerciseDTO,
  UpdateExerciseDTO,
  ExerciseResponseDTO,
} from '../dto/exercise.dto.js';

/**
 * ExerciseController — Transport / HTTP Layer для упражнений (ЛР7, T1).
 *
 * Ответственность контроллера:
 *  1. Разобрать запрос в DTO.
 *  2. Вызвать сервис.
 *  3. Сформировать JSON-ответ с правильным кодом состояния.
 *
 * Контроллер НЕ содержит:
 *  - SQL-запросов (это дело репозитория)
 *  - Бизнес-правил (это дело сервиса)
 *
 * Ошибки предметной области (ErrNotFound, ErrConflict и т.д.)
 * перехватываются centralErrorHandler в index.ts (ЛР7, T6).
 */
export class ExerciseController {
  constructor(private readonly service: IExerciseService) {}

  // POST /api/v1/exercises
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = req.body as CreateExerciseDTO;
      const input = fromCreateDTO(dto);
      const exercise = await this.service.create(input);
      const responseDTO = toResponseDTO(exercise);

      // Т6: при создании возвращается заголовок Location
      res.setHeader('Location', `/api/v1/exercises/${exercise.id}`);
      res.status(201).json(responseDTO);
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/exercises/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const exercise = await this.service.getById(req.params['id'] ?? '');
      res.status(200).json(toResponseDTO(exercise));
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/exercises?limit=20&offset=0
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const limit = parseInt(String(req.query['limit'] ?? '20'), 10);
      const offset = parseInt(String(req.query['offset'] ?? '0'), 10);
      const exercises = await this.service.list(limit, offset);
      res.status(200).json(exercises.map(toResponseDTO));
    } catch (err) {
      next(err);
    }
  };

  // PUT /api/v1/exercises/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = req.body as UpdateExerciseDTO;
      const input = fromUpdateDTO(dto);
      const updated = await this.service.update(req.params['id'] ?? '', input);
      res.status(200).json(toResponseDTO(updated));
    } catch (err) {
      next(err);
    }
  };

  // DELETE /api/v1/exercises/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params['id'] ?? '');
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
}

// ---------------------------------------------------------------------------
// Маппинг DTO ↔ доменная модель
// Конфиденциальные поля (если бы были) сюда не попали бы
// ---------------------------------------------------------------------------

function fromCreateDTO(dto: CreateExerciseDTO) {
  return {
    name: dto.name,
    muscleGroup: dto.muscle_group,
    movementPattern: dto.movement_pattern,
    equipment: dto.equipment ?? 'barbell',
  };
}

function fromUpdateDTO(dto: UpdateExerciseDTO) {
  const result: Partial<{ name: string; muscleGroup: string; movementPattern: Exercise['movementPattern']; equipment: string }> = {};
  if (dto.name !== undefined) result.name = dto.name;
  if (dto.muscle_group !== undefined) result.muscleGroup = dto.muscle_group;
  if (dto.movement_pattern !== undefined) result.movementPattern = dto.movement_pattern;
  if (dto.equipment !== undefined) result.equipment = dto.equipment;
  return result;
}

function toResponseDTO(exercise: Exercise): ExerciseResponseDTO {
  return {
    id: exercise.id,
    name: exercise.name,
    muscle_group: exercise.muscleGroup,
    movement_pattern: exercise.movementPattern,
    equipment: exercise.equipment,
    created_at: exercise.createdAt instanceof Date
      ? exercise.createdAt.toISOString()
      : String(exercise.createdAt),
  };
}
