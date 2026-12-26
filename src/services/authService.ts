/**
 * Casos de uso de autenticación.
 *
 * El servicio solo valida y persiste; la firma del JWT se hace en la ruta con
 * la instancia de Fastify para mantener el dominio libre de infraestructura.
 */
import type { User } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../lib/errors'
import { hashPassword, verifyPassword } from '../lib/password'
import { prisma } from '../lib/prisma'
import { parse } from '../lib/validation'
import type { Role } from '../types/domain'

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(7).max(20).optional(),
  password: z.string().min(8).max(72),
})

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(72),
})

/** Datos públicos de un usuario (sin `passwordHash`). */
export function publicUser(user: User) {
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    storeId: user.storeId,
    createdAt: user.createdAt.toISOString(),
  }
}

/** Payload que se firma en el JWT. */
export function tokenPayload(user: User) {
  return {
    sub: user.id,
    role: user.role as Role,
    storeId: user.storeId,
  }
}

export const AuthService = {
  /**
   * Registra un comprador. Los roles internos se crean por seed.
   *
   * @throws AppError 409 si el correo ya existe.
   */
  async register(input: unknown): Promise<User> {
    const data = parse(registerSchema, input)
    const email = data.email.toLowerCase()

    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      throw new AppError(409, 'EMAIL_TAKEN', 'Ya existe una cuenta con este correo.')
    }

    return prisma.user.create({
      data: {
        role: 'customer',
        name: data.name,
        email,
        phone: data.phone,
        passwordHash: hashPassword(data.password),
        status: 'active',
      },
    })
  },

  /**
   * Valida credenciales y devuelve el usuario activo.
   *
   * @throws AppError 401 con mensaje genérico para no filtrar qué campo falló.
   */
  async login(input: unknown): Promise<User> {
    const data = parse(loginSchema, input)
    const user = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() } })

    if (!user || !verifyPassword(data.password, user.passwordHash)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos.')
    }

    if (user.status !== 'active') {
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'La cuenta está suspendida.')
    }

    return user
  },

  /** Devuelve el perfil con su tienda, si pertenece a una. */
  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { store: { select: { id: true, name: true, slug: true } } },
    })

    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Usuario no encontrado.')
    }

    return { ...publicUser(user), store: user.store }
  },
}
