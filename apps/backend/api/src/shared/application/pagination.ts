/**
 * Shared pagination helper used by list use-cases.
 */
export interface Page {
  page: number;
  limit: number;
}

export const pageOf = (page = 1, limit = 20): Page => ({
  page: Math.max(1, page),
  limit: Math.min(100, Math.max(1, limit)),
});

export const skipOf = (p: Page): number => (p.page - 1) * p.limit;
