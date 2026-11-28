import { z } from 'zod';

/** List query contract: ?page=1&limit=20 → meta */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
}

export const buildMeta = (
  page: number,
  limit: number,
  total: number,
): PageMeta => ({ page, limit, total });
