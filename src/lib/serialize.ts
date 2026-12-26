/**
 * Mappers entre modelos Prisma y DTOs de la API.
 *
 * Mantienen el contrato público estable y evitan exponer columnas internas
 * como `passwordHash`.
 */
import type { Prisma } from '@prisma/client'
import type { IntentDomain, StoreOrigin } from '../types/domain'
import { DOMAIN_VALUES, STORE_ORIGIN_VALUES } from '../types/domain'
import type { SearchProduct } from '../types/search'

/** Relaciones mínimas para serializar un producto de catálogo. */
export const productInclude = {
  store: true,
  category: true,
  variants: { where: { isActive: true } },
} satisfies Prisma.ProductInclude

export type ProductWithRelations = Prisma.ProductGetPayload<{ include: typeof productInclude }>

/** Relaciones para el detalle de producto (PDP). */
export const productDetailInclude = {
  store: true,
  category: true,
  images: { orderBy: { position: 'asc' } },
  variants: { where: { isActive: true } },
} satisfies Prisma.ProductInclude

export type ProductDetail = Prisma.ProductGetPayload<{ include: typeof productDetailInclude }>

/** Relaciones para el detalle de una orden. */
export const orderDetailInclude = {
  items: {
    include: {
      product: { include: { store: true, category: true } },
    },
  },
  payment: true,
  shipment: { include: { trackingEvents: { orderBy: { occurredAt: 'asc' } } } },
  store: { select: { id: true, name: true, slug: true, storeOrigin: true } },
  user: { select: { id: true, name: true, email: true } },
} satisfies Prisma.OrderInclude

export type OrderWithDetail = Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>

/** Relaciones para listados de órdenes. */
export const orderSummaryInclude = {
  items: true,
  payment: true,
  shipment: true,
  store: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.OrderInclude

export type OrderWithSummary = Prisma.OrderGetPayload<{ include: typeof orderSummaryInclude }>

function asStoreOrigin(value: string): StoreOrigin {
  return (STORE_ORIGIN_VALUES as readonly string[]).includes(value)
    ? (value as StoreOrigin)
    : 'marketify'
}

function asIntentDomain(value: string): IntentDomain {
  return (DOMAIN_VALUES as readonly string[]).includes(value)
    ? (value as IntentDomain)
    : 'general'
}

/** Parsea un JSON almacenado en SQLite sin romper la respuesta si está corrupto. */
export function safeJson(value: string | null | undefined): unknown {
  if (!value) return null
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}

/** Convierte un producto Prisma al contrato `SearchProduct`. */
export function productDto(product: ProductWithRelations): SearchProduct {
  return {
    id: product.id,
    sku: product.sku,
    slug: product.slug,
    name: product.name,
    subtitle: product.subtitle,
    description: product.description ?? undefined,
    brand: product.brand,
    category: product.category.name,
    domain: asIntentDomain(product.domain),
    price: product.price,
    originalPrice: product.originalPrice ?? undefined,
    currency: 'COP',
    image: product.image,
    rating: product.rating,
    reviewsCount: product.reviewsCount,
    inStock: product.stockCount > 0,
    stockCount: product.stockCount,
    storeOrigin: asStoreOrigin(product.store.storeOrigin),
    storeName: product.store.name,
    storeUrl: product.store.url ?? '',
    deliveryTimeEstimate: product.deliveryTimeEstimate ?? '2-4 días',
    isHeavyItem: product.isHeavyItem,
    lowStockThreshold: product.lowStockThreshold,
    viewCount: product.viewCount,
  }
}

/** Serializa el detalle de producto con imágenes y variantes. */
export function productDetailDto(product: ProductDetail) {
  return {
    ...productDto(product),
    status: product.status,
    colors: safeJson(product.colors),
    specs: safeJson(product.specs),
    images: product.images.map((image) => ({
      id: image.id,
      url: image.url,
      position: image.position,
    })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      attributes: safeJson(variant.attributes),
      priceOverride: variant.priceOverride,
      stockCount: variant.stockCount,
    })),
  }
}

/** Serializa una orden completa para comprador, vendedor o logística. */
export function orderDetailDto(order: OrderWithDetail) {
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    total: order.total,
    subtotal: order.subtotal,
    shippingCost: order.shippingCost,
    discountTotal: order.discountTotal,
    couponCode: order.couponCode,
    currency: order.currency,
    createdAt: order.createdAt.toISOString(),
    store: order.store ? { id: order.store.id, name: order.store.name } : null,
    customer: {
      name: order.guestName,
      phone: order.guestPhone,
      email: order.guestEmail ?? undefined,
    },
    address: safeJson(order.addressSnapshot),
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      name: item.productNameSnapshot,
      variant: safeJson(item.variantSnapshot),
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      total: item.unitPrice * item.quantity,
      image: item.product.image,
      store: item.product.store.name,
    })),
    payment: order.payment
      ? {
          provider: order.payment.provider,
          method: order.payment.method,
          status: order.payment.status,
          amount: order.payment.amount,
          reference: order.payment.reference,
          paidAt: order.payment.paidAt?.toISOString() ?? null,
        }
      : null,
    shipment: order.shipment
      ? {
          carrier: order.shipment.carrier,
          trackingCode: order.shipment.trackingCode,
          status: order.shipment.status,
          estimatedDeliveryAt: order.shipment.estimatedDeliveryAt?.toISOString() ?? null,
          driverName: order.shipment.driverName,
          driverPhone: order.shipment.driverPhone,
          vehicle: order.shipment.vehicle,
          currentLocation:
            order.shipment.currentLat !== null && order.shipment.currentLng !== null
              ? { lat: order.shipment.currentLat, lng: order.shipment.currentLng }
              : null,
          events: order.shipment.trackingEvents.map((event) => ({
            id: event.id,
            status: event.status,
            label: event.label,
            description: event.description,
            location: event.location,
            occurredAt: event.occurredAt.toISOString(),
          })),
        }
      : null,
  }
}

/** Resumen de orden para listados. */
export function orderSummaryDto(order: OrderWithSummary) {
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    total: order.total,
    currency: order.currency,
    createdAt: order.createdAt.toISOString(),
    customerName: order.guestName,
    itemsCount: order.items.reduce((total, item) => total + item.quantity, 0),
    store: order.store?.name ?? null,
    paymentStatus: order.payment?.status ?? null,
    trackingCode: order.shipment?.trackingCode ?? null,
  }
}
