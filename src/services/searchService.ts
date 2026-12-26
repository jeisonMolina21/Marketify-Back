/**
 * Motor de búsqueda del backend.
 *
 * Replica el contrato `SearchEngineResponse` del frontend: normalización,
 * extracción de entidades, filtros, ranking, facetas, sugerencias y corrección.
 * Para el MVP se resuelve sobre SQLite y se rankea en memoria; la interfaz
 * permite sustituir la fuente por Meilisearch/Typesense en fase 2.
 */
import type { Prisma } from '@prisma/client'
import type { ProductWithRelations } from '../lib/serialize'
import { productDto, productInclude } from '../lib/serialize'
import { prisma } from '../lib/prisma'
import type { IntentDomain, StoreOrigin } from '../types/domain'
import type {
  ExtractedEntities,
  FacetCount,
  SearchEngineResponse,
  SearchFacets,
  SearchFilters,
} from '../types/search'

const DOMAIN_LABELS: Record<IntentDomain, string> = {
  electronics_tv: 'Televisores y audio',
  lumber_construction: 'Construcción y madera',
  tools_hardware: 'Herramientas y ferretería',
  appliances_kitchen: 'Electrodomésticos',
  furniture_home: 'Muebles y hogar',
  computing_mobile: 'Computación y móviles',
  apparel_footwear: 'Moda y calzado',
  sports_fitness: 'Deportes y fitness',
  beauty_care: 'Belleza y cuidado',
  automotive: 'Automotriz',
  groceries_pantry: 'Mercado y despensa',
  general: 'General',
}

const DOMAIN_KEYWORDS: Array<{ domain: IntentDomain; keywords: string[] }> = [
  { domain: 'computing_mobile', keywords: ['laptop', 'portatil', 'computador', 'celular', 'tablet', 'audifonos', 'macbook', 'iphone'] },
  { domain: 'electronics_tv', keywords: ['tv', 'televisor', 'pantalla', 'oled', 'qled', 'monitor', 'sonido'] },
  { domain: 'appliances_kitchen', keywords: ['nevera', 'lavadora', 'microondas', 'licuadora', 'estufa', 'aire acondicionado', 'electrodomestico'] },
  { domain: 'furniture_home', keywords: ['sofa', 'silla', 'mesa', 'cama', 'escritorio', 'mueble', 'comedor'] },
  { domain: 'tools_hardware', keywords: ['taladro', 'herramienta', 'llave', 'sierra', 'martillo', 'destornillador'] },
  { domain: 'lumber_construction', keywords: ['madera', 'tabla', 'cemento', 'varilla', 'construccion', 'mdf'] },
  { domain: 'apparel_footwear', keywords: ['zapato', 'zapatilla', 'camiseta', 'ropa', 'tenis', 'chaqueta'] },
  { domain: 'sports_fitness', keywords: ['bicicleta', 'pesa', 'mancuerna', 'fitness', 'yoga', 'deporte'] },
  { domain: 'beauty_care', keywords: ['crema', 'skincare', 'perfume', 'protector solar', 'belleza'] },
  { domain: 'automotive', keywords: ['carro', 'moto', 'aceite', 'llanta', 'automotriz'] },
  { domain: 'groceries_pantry', keywords: ['mercado', 'cafe', 'arroz', 'despensa', 'comida'] },
]

const BRANDS = [
  'Apple',
  'Samsung',
  'LG',
  'Sony',
  'Nike',
  'Adidas',
  'Bosch',
  'Makita',
  'Stanley',
  'La Roche-Posay',
  'Mobil',
  'Juan Valdez',
  'Argos',
  'Homecenter',
  'Éxito',
  'Alkosto',
  'Falabella',
  'Mercado Libre',
  'Marketify',
]

const HEAVY_KEYWORDS = ['nevera', 'lavadora', 'sofa', 'mueble', 'cama', 'mesa', 'cemento', 'madera', 'bicicleta']

const STORE_COLORS: Record<string, string> = {
  homecenter: '#EA580C',
  exito: '#EAB308',
  alkosto: '#2563EB',
  falabella: '#16A34A',
  mercadolibre: '#FACC15',
  marketify: '#10B981',
}

const POPULAR_SUGGESTIONS = [
  'televisor 55 pulgadas',
  'taladro percutor',
  'sofa modular',
  'laptop 16 gb',
  'zapatillas running',
  'cafe 500 g',
]

/** Normaliza texto: minúsculas, sin acentos y con espacios simples. */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

function tokenize(value: string): string[] {
  const normalized = normalizeText(value)
  return normalized.length > 0 ? normalized.split(' ') : []
}

/** Detecta el dominio de intención a partir de palabras clave. */
export function detectDomain(value: string): IntentDomain {
  const normalized = normalizeText(value)
  const match = DOMAIN_KEYWORDS.find(({ keywords }) =>
    keywords.some((keyword) => normalized.includes(keyword))
  )
  return match?.domain ?? 'general'
}

/** Detecta una marca conocida dentro de la consulta. */
export function detectBrand(value: string): string | undefined {
  const normalized = normalizeText(value)
  return BRANDS.find((brand) => normalized.includes(normalizeText(brand)))
}

function parsePriceLimit(normalized: string): { min?: number; max?: number } | undefined {
  const toNumber = (raw: string) => Number(raw.replace(/[^\d]/g, ''))

  const maxMatch = normalized.match(/(?:hasta|menos de|maximo|max)\s*\$?\s*([\d.]+)/)
  const minMatch = normalized.match(/(?:desde|mas de|minimo|min)\s*\$?\s*([\d.]+)/)

  const max = maxMatch?.[1] ? toNumber(maxMatch[1]) : undefined
  const min = minMatch?.[1] ? toNumber(minMatch[1]) : undefined

  if (min === undefined && max === undefined) return undefined
  return { min, max }
}

/** Construye las entidades detectadas en la consulta. */
export function buildEntities(rawQuery: string): ExtractedEntities {
  const normalizedQuery = normalizeText(rawQuery)
  const detectedDomain = detectDomain(normalizedQuery)
  const detectedBrand = detectBrand(normalizedQuery)
  const isHeavyFreight = HEAVY_KEYWORDS.some((keyword) => normalizedQuery.includes(keyword))

  return {
    rawQuery,
    normalizedQuery,
    detectedDomain,
    domainLabel: DOMAIN_LABELS[detectedDomain],
    detectedBrand,
    detectedAttributes: [],
    priceLimit: parsePriceLimit(normalizedQuery),
    isHeavyFreight,
    confidence: detectedDomain === 'general' ? 0.5 : 0.75,
  }
}

function scoreProduct(product: ProductWithRelations, tokens: string[], phrase: string): number {
  if (tokens.length === 0) return product.rating

  const haystack = normalizeText(
    `${product.name} ${product.subtitle} ${product.brand} ${product.category.name} ${product.store.name}`
  )

  let score = product.rating * 0.1
  if (phrase.length > 0 && haystack.includes(phrase)) score += 4

  for (const token of tokens) {
    if (haystack.includes(token)) score += 3
    if (normalizeText(product.name).includes(token)) score += 2
    if (normalizeText(product.brand).includes(token)) score += 2
    if (normalizeText(product.category.name).includes(token)) score += 1
  }

  return score
}

/** Calcula facetas sobre el conjunto ya filtrado. */
export function computeFacets(products: ProductWithRelations[]): SearchFacets {
  const stores = new Map<string, FacetCount>()
  const categories = new Map<string, FacetCount>()
  const brands = new Map<string, FacetCount>()
  let min = Number.POSITIVE_INFINITY
  let max = 0

  for (const product of products) {
    min = Math.min(min, product.price)
    max = Math.max(max, product.price)

    const storeId = product.store.storeOrigin
    const storeFacet = stores.get(storeId)
    if (storeFacet) {
      storeFacet.count += 1
    } else {
      stores.set(storeId, {
        id: storeId,
        label: product.store.name,
        count: 1,
        colorHex: STORE_COLORS[storeId] ?? '#10B981',
      })
    }

    const categoryId = product.category.slug
    const categoryFacet = categories.get(categoryId)
    if (categoryFacet) {
      categoryFacet.count += 1
    } else {
      categories.set(categoryId, { id: categoryId, label: product.category.name, count: 1 })
    }

    const brandFacet = brands.get(product.brand)
    if (brandFacet) {
      brandFacet.count += 1
    } else {
      brands.set(product.brand, { id: product.brand, label: product.brand, count: 1 })
    }
  }

  return {
    stores: [...stores.values()].sort((a, b) => b.count - a.count),
    categories: [...categories.values()].sort((a, b) => b.count - a.count),
    priceRange: {
      min: Number.isFinite(min) ? min : 0,
      max,
    },
    brands: [...brands.values()].sort((a, b) => b.count - a.count).slice(0, 8),
  }
}

function levenshtein(a: string, b: string): number {
  const rows = a.length + 1
  const cols = b.length + 1
  const matrix: number[][] = Array.from({ length: rows }, () => Array<number>(cols).fill(0))

  for (let row = 0; row < rows; row += 1) matrix[row][0] = row
  for (let col = 0; col < cols; col += 1) matrix[0][col] = col

  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = a[row - 1] === b[col - 1] ? 0 : 1
      matrix[row][col] = Math.min(
        matrix[row - 1][col] + 1,
        matrix[row][col - 1] + 1,
        matrix[row - 1][col - 1] + cost
      )
    }
  }

  return matrix[rows - 1][cols - 1]
}

/** Vocabulario mínimo para corregir errores de escritura evidentes. */
const CORRECTION_VOCABULARY = [...BRANDS, ...Object.values(DOMAIN_LABELS)]

/**
 * Devuelve una corrección si alguna palabra está a distancia 1–2 de un término
 * conocido del vocabulario. No intenta corregir términos válidos fuera de él.
 */
export function findCorrection(rawQuery: string): string | undefined {
  const tokens = rawQuery.split(/\s+/).filter(Boolean)
  const normalizedVocabulary = CORRECTION_VOCABULARY.map(normalizeText)
  let changed = false

  const corrected = tokens.map((token) => {
    const normalized = normalizeText(token)
    if (normalized.length < 4 || normalizedVocabulary.includes(normalized)) return token
    if (normalizedVocabulary.some((word) => word.includes(normalized))) return token

    let best: { word: string; distance: number } | undefined
    for (const candidate of normalizedVocabulary) {
      const distance = levenshtein(normalized, candidate)
      if (distance <= 2 && (!best || distance < best.distance)) {
        best = { word: candidate, distance }
      }
    }

    if (!best) return token
    changed = true
    return best.word
  })

  return changed ? corrected.join(' ') : undefined
}

/** Genera sugerencias contextuales por dominio. */
export function suggestionsFor(rawQuery: string, entities: ExtractedEntities): string[] {
  const normalized = entities.normalizedQuery
  const domainSuggestions: Record<IntentDomain, string[]> = {
    electronics_tv: ['televisor 55 pulgadas', 'smart tv 4k', 'barra de sonido'],
    lumber_construction: ['cemento 50 kg', 'madera mdf', 'varilla corrugada'],
    tools_hardware: ['taladro percutor', 'set de llaves', 'sierra circular'],
    appliances_kitchen: ['nevera no frost', 'lavadora carga frontal', 'microondas'],
    furniture_home: ['sofa modular', 'silla ergonomica', 'mesa de comedor'],
    computing_mobile: ['laptop 16 gb', 'celular 128 gb', 'audifonos bluetooth'],
    apparel_footwear: ['zapatillas running', 'camiseta de algodon', 'chaqueta'],
    sports_fitness: ['bicicleta mtb', 'mancuernas', 'yoga mat'],
    beauty_care: ['crema hidratante', 'protector solar', 'perfume'],
    automotive: ['aceite 5w-30', 'llantas', 'bateria'],
    groceries_pantry: ['cafe 500 g', 'arroz', 'mercado'],
    general: [],
  }

  const candidates = normalized.length === 0
    ? POPULAR_SUGGESTIONS
    : [
        ...domainSuggestions[entities.detectedDomain],
        `${rawQuery} en Homecenter`,
        `${rawQuery} en Éxito`,
        `${rawQuery} en Alkosto`,
        `${rawQuery} con envio express`,
      ]

  return [...new Set(candidates.map((item) => item.trim()).filter(Boolean))].slice(0, 6)
}

export const SearchService = {
  /**
   * Ejecuta la búsqueda federada y devuelve el contrato completo.
   *
   * @param params Consulta, filtros y paginación ya validados por la ruta.
   */
  async search(params: {
    query: string
    filters: SearchFilters
    page: number
    limit: number
  }): Promise<SearchEngineResponse> {
    const started = performance.now()
    const rawQuery = params.query.trim()
    const entities = buildEntities(rawQuery)
    const tokens = tokenize(rawQuery)

    const where: Prisma.ProductWhereInput = { status: 'active' }
    if (params.filters.storeOrigin && params.filters.storeOrigin !== 'all') {
      where.store = { storeOrigin: params.filters.storeOrigin }
    }
    if (params.filters.category && params.filters.category !== 'all') {
      where.category = {
        OR: [
          { id: params.filters.category },
          { slug: params.filters.category },
          { name: params.filters.category },
        ],
      }
    }
    if (params.filters.onlyInStock) where.stockCount = { gt: 0 }
    if (params.filters.priceRange) {
      where.price = { gte: params.filters.priceRange[0], lte: params.filters.priceRange[1] }
    }

    const products = await prisma.product.findMany({ where, include: productInclude })

    const filtered = products.filter((product) => {
      if (entities.priceLimit?.max !== undefined && product.price > entities.priceLimit.max) return false
      if (entities.priceLimit?.min !== undefined && product.price < entities.priceLimit.min) return false
      if (tokens.length === 0) return true

      const haystack = normalizeText(
        `${product.name} ${product.subtitle} ${product.brand} ${product.category.name} ${product.store.name}`
      )
      return tokens.every((token) => haystack.includes(token))
    })

    const scored = filtered.map((product) => ({
      product,
      score: scoreProduct(product, tokens, entities.normalizedQuery),
    }))

    const sortBy = params.filters.sortBy ?? 'relevance'
    scored.sort((a, b) => {
      if (sortBy === 'price_asc') return a.product.price - b.product.price
      if (sortBy === 'price_desc') return b.product.price - a.product.price
      if (sortBy === 'rating') return b.product.rating - a.product.rating
      return b.score - a.score || b.product.rating - a.product.rating
    })

    const totalHits = scored.length
    const offset = (params.page - 1) * params.limit
    const results = scored.slice(offset, offset + params.limit).map(({ product, score }) => ({
      ...productDto(product),
      relevanceScore: Number(score.toFixed(2)),
    }))

    const tookMs = Math.max(1, Math.round(performance.now() - started))

    // Analítica: no bloquea la respuesta si falla el registro.
    void prisma.searchQuery
      .create({
        data: {
          query: rawQuery.slice(0, 120),
          normalized: entities.normalizedQuery.slice(0, 120),
          resultsCount: totalHits,
          tookMs,
        },
      })
      .catch(() => undefined)

    return {
      query: rawQuery,
      entities,
      totalHits,
      tookMs,
      results,
      facets: computeFacets(filtered),
      suggestions: suggestionsFor(rawQuery, entities),
      correction: findCorrection(rawQuery),
    }
  },

  /** Autocompletado y corrección para el buscador. */
  suggest(query: string) {
    const entities = buildEntities(query)
    return {
      suggestions: suggestionsFor(query, entities),
      correction: findCorrection(query),
    }
  },
}
