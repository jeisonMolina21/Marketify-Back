/**
 * Configuración central del backend.
 *
 * El proyecto puede correr sin `.env` gracias a valores por defecto seguros
 * para desarrollo. En producción se exige un `JWT_SECRET` real.
 */
import dotenv from 'dotenv'

dotenv.config()

const nodeEnv = process.env.NODE_ENV ?? 'development'
const isProduction = nodeEnv === 'production'

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET es obligatorio en producción.')
}

/** Convierte una variable numérica evitando `NaN`. */
function numberFromEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

/** Configuración inmutable de la aplicación. */
export const env = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: numberFromEnv(process.env.PORT, 3000),
  host: process.env.HOST ?? '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL ?? 'file:./dev.db',
  jwtSecret: process.env.JWT_SECRET ?? 'marketify-dev-secret-change-me-please-1234567890',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  logLevel: process.env.LOG_LEVEL ?? 'info',
  appUrl: process.env.APP_URL ?? 'http://localhost:3000',
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  docsEnabled: (process.env.DOCS_ENABLED ?? 'true') !== 'false',
  paymentProvider: process.env.PAYMENT_PROVIDER ?? 'wompi',
  wompiPublicKey: process.env.WOMPI_PUBLIC_KEY ?? '',
  wompiIntegritySecret: process.env.WOMPI_INTEGRITY_SECRET ?? '',
  wompiEventsSecret: process.env.WOMPI_EVENTS_SECRET ?? '',
  wompiCheckoutUrl: process.env.WOMPI_CHECKOUT_URL ?? 'https://checkout.wompi.co/p/',
  wompiCurrency: process.env.WOMPI_CURRENCY ?? 'COP',
  freeShippingThreshold: numberFromEnv(process.env.FREE_SHIPPING_THRESHOLD, 100_000),
  standardShippingCost: numberFromEnv(process.env.STANDARD_SHIPPING_COST, 12_000),
  checkoutReservationMinutes: numberFromEnv(process.env.CHECKOUT_RESERVATION_MINUTES, 15),
  n8nWebhookUrl: process.env.N8N_WEBHOOK_URL ?? '',
  lowStockAlertEmail: process.env.LOW_STOCK_ALERT_EMAIL ?? 'ops@marketify.co',
} as const

/** Indica si las credenciales mínimas de Wompi están presentes. */
export function isWompiConfigured(): boolean {
  return Boolean(env.wompiPublicKey && env.wompiIntegritySecret && env.wompiEventsSecret)
}

// Prisma Client lee `DATABASE_URL` del entorno al instanciarse.
process.env.DATABASE_URL = env.databaseUrl
