/**
 * Utilidades de validación con Zod.
 */
import { z } from 'zod'
import { AppError } from './errors'

/**
 * Valida datos externos y lanza un `AppError` 422 con el detalle de los campos.
 *
 * @param schema Esquema Zod que describe el contrato de entrada.
 * @param data Datos sin validar (body, query o params).
 * @returns Datos tipados y validados.
 * @throws AppError cuando la validación falla.
 */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data)
  if (!result.success) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'Los datos enviados no son válidos.',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }))
    )
  }

  return result.data
}
