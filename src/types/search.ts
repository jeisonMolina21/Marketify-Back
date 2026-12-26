/**
 * Contrato de búsqueda federada compartido con el frontend.
 *
 * El frontend ya consume esta forma (`SearchEngineResponse`); el backend la
 * replica para que la migración de mocks a HTTP sea directa.
 */
import type { IntentDomain, StoreOrigin } from './domain'

/** Entidades detectadas en la consulta del usuario. */
export interface ExtractedEntities {
  rawQuery: string
  normalizedQuery: string
  detectedDomain: IntentDomain
  domainLabel: string
  detectedBrand?: string
  detectedAttributes: string[]
  priceLimit?: { min?: number; max?: number }
  isHeavyFreight: boolean
  confidence: number
}

/** Filtros que acompañan a la búsqueda. */
export interface SearchFilters {
  storeOrigin?: StoreOrigin | 'all'
  category?: string | 'all'
  priceRange?: [number, number]
  onlyInStock?: boolean
  sortBy?: 'relevance' | 'price_asc' | 'price_desc' | 'rating'
}

/** Producto normalizado que devuelve el buscador. */
export interface SearchProduct {
  id: string
  sku: string
  slug: string
  name: string
  subtitle: string
  description?: string
  brand: string
  category: string
  domain: IntentDomain
  price: number
  originalPrice?: number
  currency: 'COP'
  image: string
  rating: number
  reviewsCount: number
  inStock: boolean
  stockCount: number
  storeOrigin: StoreOrigin
  storeName: string
  storeUrl: string
  deliveryTimeEstimate: string
  isHeavyItem: boolean
  lowStockThreshold?: number
  viewCount?: number
  relevanceScore?: number
}

/** Conteo de una faceta. */
export interface FacetCount {
  id: string
  label: string
  count: number
  colorHex?: string
}

/** Facetas calculadas sobre el conjunto de resultados. */
export interface SearchFacets {
  stores: FacetCount[]
  categories: FacetCount[]
  priceRange: { min: number; max: number }
  brands: FacetCount[]
}

/** Respuesta completa del motor. */
export interface SearchEngineResponse {
  query: string
  entities: ExtractedEntities
  totalHits: number
  tookMs: number
  results: SearchProduct[]
  facets: SearchFacets
  suggestions: string[]
  correction?: string
}
