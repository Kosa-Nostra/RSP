import { z } from 'zod';

/**
 * Общие DTO и декларативные схемы валидации параметров запроса и пути (ЛР8, B3, B6)
 */

/** Строгий парсер целого числа из строки query-параметра */
function intQueryParam(defaultVal: number, fieldName: string) {
  return z.preprocess(
    (val) => {
      if (val === undefined) return defaultVal;
      if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) {
        return Number(val.trim());
      }
      return val;
    },
    z.number({ error: `${fieldName} must be an integer` }).int(`${fieldName} must be an integer`),
  );
}

/** Query-параметры пагинации: ?limit=20&offset=0 (B3) */
export const ListQuerySchema = z.object({
  limit: intQueryParam(20, 'limit').pipe(
    z.number()
      .min(1, 'limit must be at least 1')
      .max(100, 'limit must be at most 100'),
  ),
  offset: intQueryParam(0, 'offset').pipe(
    z.number()
      .min(0, 'offset must be at least 0'),
  ),
});

export type ListQueryDTO = z.infer<typeof ListQuerySchema>;

/** Параметр пути :id — должен быть UUID (B3) */
export const UuidParamSchema = z.object({
  id: z.guid({ error: 'id must be a valid UUID' }),
});

export type UuidParamDTO = z.infer<typeof UuidParamSchema>;

/** Деталь ошибки по конкретному полю (Таблица 2 ЛР8) */
export interface ErrorDetailDTO {
  field: string;
  issue: string;
}

/** Единый формат ответа об ошибке API (Таблица 2 ЛР8) */
export interface ErrorResponseDTO {
  error: {
    code: string;
    message: string;
    details?: ErrorDetailDTO[];
    requestId: string;
    timestamp: string;
  };
}
