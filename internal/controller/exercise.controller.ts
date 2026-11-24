import { Request, Response, NextFunction } from 'express';
import type { IExerciseService } from '../service/exercise.service.js';
import type { Exercise } from '../domain/exercise.js';
import type { ExerciseResponseDTO } from '../dto/exercise.dto.js';

/**
 * ExerciseController — Transport / HTTP Layer (ЛР7 + ЛР8).
 *
 * ЛР8: Контроллер НЕ парсит и НЕ валидирует данные вручную.
 * Валидация выполнена middleware validate() до вызова контроллера.
 * req.body, req.query, req.params уже содержат провалидированные данные.
 * Контроллер только вызывает сервис и формирует ответ.
 *
 * Ошибки не обрабатываются вручную — передаются в centralErrorHandler через next(err).
 */
export class ExerciseController {
  constructor(private readonly service: IExerciseService) {}

  // POST /api/v1/exercises
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // req.body уже провалидирован CreateExerciseSchema
      const input = {
        name: req.body.name,
        muscleGroup: req.body.muscle_group,
        movementPattern: req.body.movement_pattern,
        equipment: req.body.equipment,
      };
      const exercise = await this.service.create(input);
      res.setHeader('Location', `/api/v1/exercises/${exercise.id}`);
      res.status(201).json(toResponseDTO(exercise));
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/exercises/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // req.params.id уже провалидирован UuidParamSchema
      const exercise = await this.service.getById(req.params['id'] as string);
      res.status(200).json(toResponseDTO(exercise));
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/exercises?limit=N&offset=M
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // req.query уже провалидирован и преобразован ListQuerySchema (строки → числа)
      const limit = req.query['limit'] as unknown as number;
      const offset = req.query['offset'] as unknown as number;
      const exercises = await this.service.list(limit, offset);
      res.status(200).json(exercises.map(toResponseDTO));
    } catch (err) {
      next(err);
    }
  };

  // PUT /api/v1/exercises/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input: Partial<{ name: string; muscleGroup: string; movementPattern: Exercise['movementPattern']; equipment: string }> = {};
      if (req.body.name !== undefined) input.name = req.body.name;
      if (req.body.muscle_group !== undefined) input.muscleGroup = req.body.muscle_group;
      if (req.body.movement_pattern !== undefined) input.movementPattern = req.body.movement_pattern;
      if (req.body.equipment !== undefined) input.equipment = req.body.equipment;

      const updated = await this.service.update(req.params['id'] as string, input);
      res.status(200).json(toResponseDTO(updated));
    } catch (err) {
      next(err);
    }
  };

  // DELETE /api/v1/exercises/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params['id'] as string);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };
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
