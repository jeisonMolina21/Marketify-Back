/**
 * Cotizador de última milla.
 *
 * Genera tarifas ilustrativas a partir de la dirección y el peso declarado.
 * En fase 2 se reemplaza por integraciones reales de transportadoras.
 */
import { z } from 'zod'
import { AppError } from '../lib/errors'
import { prisma } from '../lib/prisma'
import { parse } from '../lib/validation'

const quoteSchema = z.object({
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(220),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive().max(99),
      })
    )
    .max(30)
    .optional(),
  isHeavyItem: z.boolean().optional(),
})

type QuoteInput = z.infer<typeof quoteSchema>

interface QuoteDraft {
  provider: string
  serviceName: string
  vehicleType: 'moto' | 'van' | 'truck'
  estimatedMinutes: number
  estimatedTimeText: string
  cost: number
  distanceKm: number
}

function roundToHundred(value: number): number {
  return Math.round(value / 100) * 100
}

/**
 * Deriva el texto del rango estimado a partir de los minutos de la cotización.
 *
 * Centralizarlo evita mutar el arreglo de cotizaciones después de crearlo y
 * garantiza que todas las transportadoras usen la misma regla.
 */
export function makeQuoteDraft(
  draft: Omit<QuoteDraft, 'estimatedTimeText'>
): QuoteDraft {
  const min = Math.max(15, draft.estimatedMinutes - 5)
  return { ...draft, estimatedTimeText: `${min}-${draft.estimatedMinutes + 5} min` }
}

export const DeliveryService = {
  /**
   * Calcula y persiste cotizaciones vigentes por 15 minutos.
   *
   * @throws AppError 404 si algún producto de la cotización no existe.
   */
  async quote(input: unknown) {
    const data: QuoteInput = parse(quoteSchema, input)

    let heavy = data.isHeavyItem ?? false
    if (data.items && data.items.length > 0) {
      const products = await prisma.product.findMany({
        where: { id: { in: data.items.map((item) => item.productId) } },
        select: { id: true, isHeavyItem: true },
      })

      if (products.length !== new Set(data.items.map((item) => item.productId)).size) {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Uno de los productos ya no existe.')
      }
      heavy = heavy || products.some((product) => product.isHeavyItem)
    }

    const distanceKm = Number((Math.min(25, 2 + data.address.length / 18) + (heavy ? 3 : 0)).toFixed(1))

    const drafts: QuoteDraft[] = [
      makeQuoteDraft({
        provider: 'Mensajeros Urbanos',
        serviceName: 'Mensajería express',
        vehicleType: 'moto',
        estimatedMinutes: Math.round(20 + distanceKm * 1.5),
        cost: roundToHundred(9000 + distanceKm * 450),
        distanceKm,
      }),
      makeQuoteDraft({
        provider: 'Rappi Express',
        serviceName: 'Entrega prioritaria',
        vehicleType: 'moto',
        estimatedMinutes: Math.round(15 + distanceKm * 1.2),
        cost: roundToHundred(12000 + distanceKm * 550),
        distanceKm,
      }),
      makeQuoteDraft({
        provider: 'Coordinadora',
        serviceName: 'Carga ligera',
        vehicleType: 'van',
        estimatedMinutes: Math.round(40 + distanceKm * 2),
        cost: roundToHundred(15000 + distanceKm * 600),
        distanceKm,
      }),
    ]

    if (heavy) {
      drafts.push(
        makeQuoteDraft({
          provider: 'Servientrega',
          serviceName: 'Carga pesada',
          vehicleType: 'truck',
          estimatedMinutes: Math.round(60 + distanceKm * 2.5),
          cost: roundToHundred(25000 + distanceKm * 800),
          distanceKm,
        })
      )
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000)
    const saved = await Promise.all(
      drafts.map((quote) =>
        prisma.deliveryQuote.create({
          data: {
            provider: quote.provider,
            serviceName: quote.serviceName,
            vehicleType: quote.vehicleType,
            cost: quote.cost,
            distanceKm: quote.distanceKm,
            estimatedMinutes: quote.estimatedMinutes,
            estimatedTimeText: quote.estimatedTimeText,
            expiresAt,
          },
        })
      )
    )

    return {
      quotes: saved.map((row, index) => ({
        id: row.id,
        provider: drafts[index].provider,
        serviceName: drafts[index].serviceName,
        vehicleType: drafts[index].vehicleType,
        estimatedMinutes: drafts[index].estimatedMinutes,
        estimatedTimeText: drafts[index].estimatedTimeText,
        cost: drafts[index].cost,
        distanceKm: drafts[index].distanceKm,
        expiresAt: row.expiresAt.toISOString(),
      })),
    }
  },
}
