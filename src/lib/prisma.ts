/**
 * Cliente único de Prisma.
 *
 * En desarrollo se reutiliza la instancia global para evitar múltiples
 * conexiones durante el hot-reload de `tsx watch`.
 */
import { PrismaClient } from '@prisma/client'
import { env } from './env'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }
const log: Array<'warn' | 'error'> = env.nodeEnv === 'development' ? ['warn', 'error'] : ['error']

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log,
  })

if (env.nodeEnv !== 'production') {
  globalForPrisma.prisma = prisma
}
