/**
 * Tipos y esquemas base del dominio Marketify.
 *
 * SQLite no soporta enums nativos: los valores se guardan como `String` y se
 * validan con Zod en la frontera de la API.
 */
import { z } from 'zod'

/** Roles disponibles para el control de acceso basado en roles (RBAC). */
export const ROLE_VALUES = ['customer', 'vendor', 'logistics', 'admin', 'super_admin'] as const
export const roleSchema = z.enum(ROLE_VALUES)
export type Role = z.infer<typeof roleSchema>

/** Estados posibles de una orden. */
export const ORDER_STATUS_VALUES = ['pending', 'packing', 'in_transit', 'delivered', 'cancelled'] as const
export const orderStatusSchema = z.enum(ORDER_STATUS_VALUES)
export type OrderStatus = z.infer<typeof orderStatusSchema>

/** Estados posibles de un pago. */
export const PAYMENT_STATUS_VALUES = ['pending', 'paid', 'failed', 'refunded'] as const
export const paymentStatusSchema = z.enum(PAYMENT_STATUS_VALUES)
export type PaymentStatus = z.infer<typeof paymentStatusSchema>

/** Estados posibles de un envío. */
export const SHIPMENT_STATUS_VALUES = ['pending', 'packing', 'in_transit', 'delivered', 'cancelled'] as const
export const shipmentStatusSchema = z.enum(SHIPMENT_STATUS_VALUES)
export type ShipmentStatus = z.infer<typeof shipmentStatusSchema>

/** Estados posibles de un producto. */
export const PRODUCT_STATUS_VALUES = ['active', 'inactive', 'draft'] as const
export const productStatusSchema = z.enum(PRODUCT_STATUS_VALUES)
export type ProductStatus = z.infer<typeof productStatusSchema>

/** Tiendas/orígenes federados que puede manejar el catálogo. */
export const STORE_ORIGIN_VALUES = ['homecenter', 'exito', 'alkosto', 'falabella', 'mercadolibre', 'marketify'] as const
export const storeOriginSchema = z.enum(STORE_ORIGIN_VALUES)
export type StoreOrigin = z.infer<typeof storeOriginSchema>

/** Dominios de intención usados por el motor de búsqueda. */
export const DOMAIN_VALUES = [
  'electronics_tv',
  'lumber_construction',
  'tools_hardware',
  'appliances_kitchen',
  'furniture_home',
  'computing_mobile',
  'apparel_footwear',
  'sports_fitness',
  'beauty_care',
  'automotive',
  'groceries_pantry',
  'general',
] as const
export const domainSchema = z.enum(DOMAIN_VALUES)
export type IntentDomain = z.infer<typeof domainSchema>

/** Usuario autenticado que viaja en el JWT y consumen los servicios. */
export interface AuthUser {
  sub: string
  role: Role
  storeId?: string | null
}
