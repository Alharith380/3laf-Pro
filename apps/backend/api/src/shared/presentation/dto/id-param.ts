import { z } from 'zod';

/** Route param contract for /:id endpoints (CUID string). */
export const idParamSchema = z.object({
  id: z.string().min(1).max(64),
});

export type IdParam = z.infer<typeof idParamSchema>;
