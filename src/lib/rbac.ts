/**
 * Guardia de control de acceso basado en roles (RBAC).
 *
 * Verifica el JWT y valida el rol firmado contra la lista permitida. Las rutas
 * públicas no la usan; las rutas administrativas la aplican como `preHandler`.
 */
import type { FastifyReply, FastifyRequest } from 'fastify'
import { roleSchema, type Role } from '../types/domain'
import { AppError } from './errors'

/** Crea un `preHandler` que exige uno de los roles indicados. */
export function requireRole(...allowed: Role[]) {
  return async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    try {
      await request.jwtVerify()
    } catch {
      throw new AppError(401, 'UNAUTHORIZED', 'No autorizado.')
    }

    const role = roleSchema.safeParse((request.user as { role?: unknown } | undefined)?.role)
    if (!role.success || !allowed.includes(role.data)) {
      throw new AppError(403, 'FORBIDDEN', 'No tienes permisos para esta operación.')
    }
  }
}
