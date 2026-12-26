/**
 * Error semántico de la aplicación.
 *
 * El handler central traduce `statusCode`, `code` y `details` a una respuesta
 * JSON estable sin filtrar stack traces ni detalles internos.
 */
export class AppError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details?: unknown

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}
