/**
 * Registro de auditoría de acciones sensibles.
 *
 * Nunca interrumpe la operación principal: si la escritura falla, se registra
 * el error en el log y se continúa.
 */
import { prisma } from './prisma'

export interface AuditInput {
  actorId?: string | null
  action: string
  entity: string
  entityId?: string | null
  before?: unknown
  after?: unknown
  ip?: string
}

function stringify(value: unknown): string | null {
  if (value === undefined || value === null) return null
  try {
    return JSON.stringify(value).slice(0, 8_000)
  } catch {
    return String(value).slice(0, 8_000)
  }
}

/** Persiste una entrada de auditoría sin bloquear la respuesta. */
export async function recordAudit(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        before: stringify(input.before),
        after: stringify(input.after),
        ip: input.ip,
      },
    })
  } catch (error) {
    console.error('[audit] no se pudo registrar la acción', error)
  }
}
