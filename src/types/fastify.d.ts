/**
 * Aumentos de tipos para los decoradores de autenticación y el payload JWT.
 */
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Role } from './domain'

declare module 'fastify' {
  interface FastifyInstance {
    /** Verifica el JWT y deja el usuario en `request.user`. */
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>
    /** Verifica el JWT y exige uno de los roles indicados. */
    authorize: (
      ...roles: Role[]
    ) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; role: Role; storeId?: string | null }
    user: { sub: string; role: Role; storeId?: string | null }
  }
}
