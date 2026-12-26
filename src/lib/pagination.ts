/**
 * Esquemas y metadatos de paginación reutilizables por las rutas.
 */
import { z } from 'zod'

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

export interface PageMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

/** Calcula los metadatos de una página. */
export function pageMeta(total: number, page: number, limit: number): PageMeta {
  return {
    total,
    page,
    limit,
    totalPages: limit > 0 ? Math.ceil(total / limit) : 0,
  }
}
