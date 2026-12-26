/**
 * Generadores de identificadores públicos.
 *
 * Los códigos de orden son legibles para soporte; los tokens de acceso y
 * seguimiento usan suficiente entropía para no ser adivinables.
 */
import { randomBytes, randomInt } from 'node:crypto'

/** Genera un código de orden con el formato `MKT-2026-89412`. */
export function generateOrderCode(now = new Date()): string {
  return `MKT-${now.getFullYear()}-${randomInt(10_000, 100_000)}`
}

/** Genera un código de rastreo público no secuencial. */
export function generateTrackingCode(): string {
  return `TRK-${randomBytes(5).toString('hex').toUpperCase()}`
}

/** Token opaco para consultar una orden sin iniciar sesión. */
export function generateAccessToken(): string {
  return randomBytes(24).toString('base64url')
}

/** Referencia única exigida por Wompi para cada intento de pago. */
export function generatePaymentReference(orderCode: string, attempt: number): string {
  return `${orderCode}-${attempt}`
}

/** Identificador de carrito anónimo. */
export function generateCartSessionId(): string {
  return randomBytes(18).toString('base64url')
}
