/**
 * Hash y verificación de contraseñas con `scrypt` nativo.
 *
 * Evita dependencias externas y nunca devuelve la contraseña en claro.
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const KEY_LENGTH = 64

/**
 * Genera un hash con sal aleatoria en formato `sal:hash`.
 *
 * @param password Contraseña en claro.
 * @returns Hash seguro para almacenar en `User.passwordHash`.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, KEY_LENGTH).toString('hex')
  return `${salt}:${derived}`
}

/**
 * Compara una contraseña con un hash almacenado usando comparación constante.
 *
 * @param password Contraseña en claro.
 * @param stored Hash almacenado en formato `sal:hash`.
 * @returns `true` solo si coinciden.
 */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false

  const expected = Buffer.from(hash, 'hex')
  const candidate = scryptSync(password, salt, KEY_LENGTH)

  return expected.length === candidate.length && timingSafeEqual(expected, candidate)
}
