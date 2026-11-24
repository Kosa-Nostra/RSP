import { Request, Response, NextFunction } from 'express';
import type { IProgramService } from '../service/program.service.js';
import type { Program } from '../domain/program.js';
import type {
  CreateProgramDTO,
  UpdateProgramDTO,
  ProgramResponseDTO,
} from '../dto/program.dto.js';

/**
 * ProgramController — Transport / HTTP Layer для тренировочных программ (ЛР7, T2).
 *
 * Контроллер НЕ содержит SQL и бизнес-правил.
 * Ошибки предметной области перехватываются centralErrorHandler в index.ts (T6).
 */
export class ProgramController {
  constructor(private readonly service: IProgramService) {}

  // POST /api/v1/programs
  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = req.body as CreateProgramDTO;
      const input = fromCreateDTO(dto);
      const program = await this.service.create(input);
      const responseDTO = toResponseDTO(program);

      // T6: при создании возвращается заголовок Location
      res.setHeader('Location', `/api/v1/programs/${program.id}`);
      res.status(201).json(responseDTO);
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/programs/:id
  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const program = await this.service.getById(req.params['id'] ?? '');
      res.status(200).json(toResponseDTO(program));
    } catch (err) {
      next(err);
    }
  };

  // GET /api/v1/programs?limit=20&offset=0
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const limit = parseInt(String(req.query['limit'] ?? '20'), 10);
      const offset = parseInt(String(req.query['offset'] ?? '0'), 10);
      const programs = await this.service.list(limit, offset);
      res.status(200).json(programs.map(toResponseDTO));
    } catch (err) {
      next(err);
    }
  };

  // PUT /api/v1/programs/:id
  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const dto = req.body as UpdateProgramDTO;
      const input = fromUpdateDTO(dto);
      const updated = await this.service.update(req.params['id'] ?? '', input);
      res.status(200).json(toResponseDTO(updated));
    } catch (err) {
      next(err);
    }
  };

  // DELETE /api/v1/programs/:id
  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params['id'] ?? '');
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  };

  // POST /api/v1/programs/:id/publish — операция изменения состояния (T2)
  publish = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const program = await this.service.publish(req.params['id'] ?? '');
      res.status(200).json(toResponseDTO(program));
    } catch (err) {
      next(err);
    }
  };
}

// ---------------------------------------------------------------------------
// Маппинг DTO ↔ доменная модель
// ---------------------------------------------------------------------------

function fromCreateDTO(dto: CreateProgramDTO) {
  return {
    title: dto.title,
    authorId: dto.author_id ?? null,
    durationWeeks: dto.duration_weeks,
    daysPerWeek: dto.days_per_week,
    progressionType: (dto.progression_type ?? 'linear') as Program['progressionType'],
    isPublic: dto.is_public ?? false,
  };
}

function fromUpdateDTO(dto: UpdateProgramDTO) {
  const result: Partial<{
    title: string;
    durationWeeks: number;
    daysPerWeek: number;
    progressionType: Program['progressionType'];
    isPublic: boolean;
  }> = {};
  if (dto.title !== undefined) result.title = dto.title;
  if (dto.duration_weeks !== undefined) result.durationWeeks = dto.duration_weeks;
  if (dto.days_per_week !== undefined) result.daysPerWeek = dto.days_per_week;
  if (dto.progression_type !== undefined) result.progressionType = dto.progression_type;
  if (dto.is_public !== undefined) result.isPublic = dto.is_public;
  return result;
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
