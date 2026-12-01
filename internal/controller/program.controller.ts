import { Request, Response, NextFunction } from 'express';
import type { IProgramService } from '../service/program.service.js';
import type { Program } from '../domain/program.js';
import type { ProgramResponseDTO } from '../dto/program.dto.js';
import { getCurrentUser } from '../middleware/auth.middleware.js';

/**
 * ProgramController — Transport / HTTP Layer (ЛР7–ЛР9).
 *
 * Извлекает actor (userId, role) из контекста запроса (после requireAuth)
 * и передаёт в ProgramService для проверки владения ресурсом (Ownership).
 */
export class ProgramController {
  constructor(private readonly service: IProgramService) {}

  // POST /api/v1/programs
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = getCurrentUser(res);
      const input = {
        title: req.body.title,
        authorId: req.body.author_id ?? null,
        durationWeeks: req.body.duration_weeks,
        daysPerWeek: req.body.days_per_week,
        progressionType: req.body.progression_type as Program['progressionType'],
        isPublic: req.body.is_public,
      };
      const program = await this.service.create(input, actor);
      res.setHeader('Location', `/api/v1/programs/${program.id}`);
      res.status(201).json(toResponseDTO(program));
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/programs/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = getCurrentUser(res);
      const program = await this.service.getById(req.params['id'] as string, actor);
      res.status(200).json(toResponseDTO(program));
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/programs?limit=N&offset=M
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = getCurrentUser(res);
      const limit = req.query['limit'] as unknown as number;
      const offset = req.query['offset'] as unknown as number;
      const programs = await this.service.list(limit, offset, actor);
      res.status(200).json(programs.map(toResponseDTO));
    } catch (err) {
      next(err);
    }
  };

  // PUT /api/v1/programs/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = getCurrentUser(res);
      const input: Partial<{
        title: string;
        durationWeeks: number;
        daysPerWeek: number;
        progressionType: Program['progressionType'];
        isPublic: boolean;
      }> = {};
      if (req.body.title !== undefined) input.title = req.body.title;
      if (req.body.duration_weeks !== undefined) input.durationWeeks = req.body.duration_weeks;
      if (req.body.days_per_week !== undefined) input.daysPerWeek = req.body.days_per_week;
      if (req.body.progression_type !== undefined) input.progressionType = req.body.progression_type;
      if (req.body.is_public !== undefined) input.isPublic = req.body.is_public;

      const updated = await this.service.update(req.params['id'] as string, input, actor);
      res.status(200).json(toResponseDTO(updated));
    } catch (err) {
      next(err);
    }
  };

  // DELETE /api/v1/programs/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = getCurrentUser(res);
      await this.service.delete(req.params['id'] as string, actor);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  // POST /api/v1/programs/:id/publish
  publish = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const actor = getCurrentUser(res);
      const program = await this.service.publish(req.params['id'] as string, actor);
      res.status(200).json(toResponseDTO(program));
    } catch (err) {
      next(err);
    }
  };
}

function toResponseDTO(program: Program): ProgramResponseDTO {
  return {
    id: program.id,
    title: program.title,
    author_id: program.authorId,
    duration_weeks: program.durationWeeks,
    days_per_week: program.daysPerWeek,
    progression_type: program.progressionType,
    is_public: program.isPublic,
    created_at: program.createdAt instanceof Date
      ? program.createdAt.toISOString()
      : String(program.createdAt),
  };
}
