import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { makeQuoteDraft } from '../src/services/deliveryService'
import { AppError } from '../src/lib/errors'
import { hashPassword, verifyPassword } from '../src/lib/password'
import { safeJson } from '../src/lib/serialize'
import { parse } from '../src/lib/validation'
import {
  DOMAIN_VALUES,
  ROLE_VALUES,
  domainSchema,
  roleSchema,
} from '../src/types/domain'

describe('AppError', () => {
  it('conserva código, estado y detalles para el handler central', () => {
    const details = [{ path: 'email', message: 'Inválido' }]
    const error = new AppError(422, 'VALIDATION_ERROR', 'Datos inválidos', details)

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('AppError')
    expect(error.statusCode).toBe(422)
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('Datos inválidos')
    expect(error.details).toEqual(details)
  })
})

describe('parse', () => {
  const schema = z.object({ email: z.string().email(), age: z.number().int() })

  it('devuelve los datos validados y aplica los transformadores de Zod', () => {
    expect(parse(schema, { email: 'a@b.com', age: 3 })).toEqual({
      email: 'a@b.com',
      age: 3,
    })
  })

  it('lanza AppError 422 con la ruta de cada campo inválido', () => {
    try {
      parse(schema, { email: 'nope', age: 'x' })
      throw new Error('La validación debería haber fallado')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      const appError = error as AppError
      expect(appError.statusCode).toBe(422)
      expect(appError.code).toBe('VALIDATION_ERROR')
      expect(appError.details).toEqual([
        { path: 'email', message: expect.any(String) },
        { path: 'age', message: expect.any(String) },
      ])
    }
  })
})

describe('password', () => {
  it('verifica un hash generado y rechaza contraseñas distintas', () => {
    const stored = hashPassword('clave-segura-123')

    expect(stored).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/)
    expect(verifyPassword('clave-segura-123', stored)).toBe(true)
    expect(verifyPassword('otra-clave', stored)).toBe(false)
  })

  it('rechaza hashes mal formados sin lanzar', () => {
    expect(verifyPassword('x', '')).toBe(false)
    expect(verifyPassword('x', 'sin-dos-puntos')).toBe(false)
  })
})

describe('safeJson', () => {
  it('devuelve null para valores vacíos', () => {
    expect(safeJson(null)).toBeNull()
    expect(safeJson(undefined)).toBeNull()
    expect(safeJson('')).toBeNull()
  })

  it('parsea JSON válido y conserva el texto corrupto', () => {
    expect(safeJson('{"a":1}')).toEqual({ a: 1 })
    expect(safeJson('no-es-json')).toBe('no-es-json')
  })
})

describe('makeQuoteDraft', () => {
  const base = {
    provider: 'Rappi Express',
    serviceName: 'Entrega prioritaria',
    vehicleType: 'moto' as const,
    cost: 12_000,
    distanceKm: 3,
  }

  it('deriva el rango estimado con un margen de ±5 minutos', () => {
    expect(makeQuoteDraft({ ...base, estimatedMinutes: 20 }).estimatedTimeText).toBe(
      '15-25 min'
    )
  })

  it('no permite un mínimo inferior a 15 minutos', () => {
    expect(makeQuoteDraft({ ...base, estimatedMinutes: 10 }).estimatedTimeText).toBe(
      '15-15 min'
    )
  })
})

describe('esquemas de dominio', () => {
  it('acepta exactamente los roles y dominios declarados', () => {
    expect(roleSchema.safeParse(ROLE_VALUES[0]).success).toBe(true)
    expect(roleSchema.safeParse('unknown').success).toBe(false)
    expect(domainSchema.safeParse(DOMAIN_VALUES[0]).success).toBe(true)
    expect(domainSchema.safeParse('unknown').success).toBe(false)
  })
})
