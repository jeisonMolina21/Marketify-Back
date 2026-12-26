/**
 * Integración con Wompi Web Checkout y verificación de eventos.
 *
 * La firma de integridad y la validación del checksum se calculan siempre en
 * el servidor; nunca se confía en la redirección del navegador.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import { env, isWompiConfigured } from './env'
import { AppError } from './errors'

export interface WompiCheckoutCustomer {
  email?: string
  fullName: string
  phone: string
}

export interface WompiCheckoutAddress {
  line: string
  city: string
  region?: string
  phone: string
}

export interface WompiCheckoutInput {
  reference: string
  amount: number
  customer: WompiCheckoutCustomer
  address: WompiCheckoutAddress
  expiresAt: Date
  redirectUrl: string
}

export interface WompiEventPayload {
  event?: string
  timestamp?: number | string
  sent_at?: string
  data?: Record<string, unknown>
  signature?: {
    properties?: string[]
    checksum?: string
  }
}

export interface WompiTransaction {
  id: string
  status: string
  reference: string
  amount_in_cents: number
  currency?: string
  payment_method_type?: string
}

/** Lanza 503 cuando faltan credenciales de Wompi. */
export function assertWompiConfigured(): void {
  if (!isWompiConfigured()) {
    throw new AppError(
      503,
      'PAYMENT_PROVIDER_NOT_CONFIGURED',
      'Wompi no está configurado. Define WOMPI_PUBLIC_KEY, WOMPI_INTEGRITY_SECRET y WOMPI_EVENTS_SECRET.'
    )
  }
}

/** SHA-256 en hexadecimal. */
function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/** Comparación de checksums en tiempo constante. */
function safeEqual(expected: string, received: string): boolean {
  const left = Buffer.from(expected, 'utf8')
  const right = Buffer.from(received, 'utf8')
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Firma de integridad exigida por Web Checkout. */
export function buildIntegritySignature(
  reference: string,
  amountInCents: number,
  expirationDate?: string
): string {
  const raw = `${reference}${amountInCents}${env.wompiCurrency}${expirationDate ?? ''}${env.wompiIntegritySecret}`
  return sha256(raw)
}

/** Construye la URL GET de Web Checkout con todos los datos del pedido. */
export function buildCheckoutUrl(input: WompiCheckoutInput): string {
  assertWompiConfigured()

  const amountInCents = Math.round(input.amount * 100)
  const expiration = input.expiresAt.toISOString()
  const signature = buildIntegritySignature(input.reference, amountInCents, expiration)

  const params = new URLSearchParams({
    'public-key': env.wompiPublicKey,
    currency: env.wompiCurrency,
    'amount-in-cents': String(amountInCents),
    reference: input.reference,
    'signature:integrity': signature,
    'redirect-url': input.redirectUrl,
    'expiration-time': expiration,
    'customer-data:full-name': input.customer.fullName,
    'customer-data:phone-number': input.customer.phone,
    'shipping-address:address-line-1': input.address.line,
    'shipping-address:country': 'CO',
    'shipping-address:city': input.address.city,
    'shipping-address:phone-number': input.address.phone,
    'shipping-address:name': input.customer.fullName,
  })

  if (input.customer.email) params.set('customer-data:email', input.customer.email)
  if (input.address.region) params.set('shipping-address:region', input.address.region)

  const url = new URL(env.wompiCheckoutUrl)
  url.search = params.toString()
  return url.toString()
}

function getByPath(source: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in current) {
      return (current as Record<string, unknown>)[key]
    }
    return undefined
  }, source)
}

/**
 * Verifica el checksum del evento.
 *
 * Wompi firma la concatenación de los valores indicados en
 * `signature.properties` (rutas relativas a `data`), el timestamp y el secreto
 * de eventos. El orden de `properties` lo define el propio evento.
 */
export function verifyWompiEvent(
  payload: WompiEventPayload,
  headerChecksum: string | undefined
): { valid: boolean; reason?: string } {
  if (!env.wompiEventsSecret) {
    return { valid: false, reason: 'WOMPI_EVENTS_SECRET_MISSING' }
  }

  const properties = payload.signature?.properties
  const timestamp = payload.timestamp
  const received = headerChecksum ?? payload.signature?.checksum

  if (!Array.isArray(properties) || properties.length === 0) {
    return { valid: false, reason: 'SIGNATURE_PROPERTIES_MISSING' }
  }
  if (timestamp === undefined || timestamp === null) {
    return { valid: false, reason: 'TIMESTAMP_MISSING' }
  }
  if (!received) {
    return { valid: false, reason: 'CHECKSUM_MISSING' }
  }

  const data = payload.data ?? {}
  const values = properties.map((property) => {
    const value = getByPath(data, property)
    return value === null || value === undefined ? '' : String(value)
  })

  const expected = sha256(`${values.join('')}${String(timestamp)}${env.wompiEventsSecret}`)
  return safeEqual(expected, received) ? { valid: true } : { valid: false, reason: 'CHECKSUM_MISMATCH' }
}

/** Extrae la transacción del evento con validación mínima. */
export function extractTransaction(payload: WompiEventPayload): WompiTransaction | null {
  const raw = payload.data?.transaction
  if (!raw || typeof raw !== 'object') return null

  const transaction = raw as Record<string, unknown>
  const id = transaction.id
  const status = transaction.status
  const reference = transaction.reference
  const amount = transaction.amount_in_cents

  if (typeof id !== 'string' || typeof status !== 'string' || typeof reference !== 'string') {
    return null
  }

  return {
    id,
    status,
    reference,
    amount_in_cents: Number(amount ?? 0),
    currency: typeof transaction.currency === 'string' ? transaction.currency : undefined,
    payment_method_type:
      typeof transaction.payment_method_type === 'string' ? transaction.payment_method_type : undefined,
  }
}

/** Mapea el estado de Wompi al estado interno del pago. */
export function mapWompiStatus(status: string): 'pending' | 'paid' | 'failed' {
  if (status === 'APPROVED') return 'paid'
  if (status === 'DECLINED' || status === 'VOIDED' || status === 'ERROR') return 'failed'
  return 'pending'
}
