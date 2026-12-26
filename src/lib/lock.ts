/**
 * Bloqueo distribuido en memoria para reservar stock.
 *
 * La interfaz imita a Redis (`acquire`/`release` con TTL) para poder migrar
 * sin cambiar los casos de uso. El TTL por defecto es de 15 minutos.
 */
import { randomUUID } from 'node:crypto'
import { AppError } from './errors'

interface LockEntry {
  token: string
  expiresAt: number
}

const locks = new Map<string, LockEntry>()
export const LOCK_TTL_MS = 15 * 60 * 1000

/**
 * Intenta adquirir un lock. Devuelve `null` si ya está tomado.
 *
 * @param key Recurso a bloquear (por ejemplo `stock:<productId>`).
 * @param ttlMs Tiempo de vida del lock en milisegundos.
 */
export function acquireLock(key: string, ttlMs = LOCK_TTL_MS): string | null {
  const now = Date.now()
  const current = locks.get(key)

  if (current) {
    if (current.expiresAt > now) return null
    locks.delete(key)
  }

  const token = randomUUID()
  locks.set(key, { token, expiresAt: now + ttlMs })
  return token
}

/**
 * Libera un lock solo si el token coincide con el dueño actual.
 *
 * @returns `true` si el lock fue liberado.
 */
export function releaseLock(key: string, token: string): boolean {
  const current = locks.get(key)
  if (!current || current.token !== token) return false
  locks.delete(key)
  return true
}

/**
 * Ejecuta una función manteniendo varios locks, liberándolos siempre.
 *
 * Los locks se adquieren en orden alfabético para evitar deadlocks.
 *
 * @throws AppError 409 si algún recurso ya está bloqueado.
 */
export async function withLock<T>(
  keys: string[],
  run: () => Promise<T>,
  ttlMs = LOCK_TTL_MS
): Promise<T> {
  const orderedKeys = [...new Set(keys)].sort()
  const acquired: Array<{ key: string; token: string }> = []

  try {
    for (const key of orderedKeys) {
      const token = acquireLock(key, ttlMs)
      if (!token) {
        throw new AppError(
          409,
          'STOCK_LOCKED',
          'Otro checkout está reservando este producto. Intenta de nuevo en unos segundos.'
        )
      }
      acquired.push({ key, token })
    }

    return await run()
  } finally {
    for (const { key, token } of acquired) {
      releaseLock(key, token)
    }
  }
}

/** Limpia todos los locks. Utilidad para pruebas. */
export function clearLocks(): void {
  locks.clear()
}
