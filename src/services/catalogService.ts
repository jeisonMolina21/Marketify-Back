/**
 * Casos de uso de catálogo: listado, detalle, tiendas y categorías.
 */
import type { Prisma } from '@prisma/client'
import { AppError } from '../lib/errors'
import { prisma } from '../lib/prisma'
import {
  productDetailDto,
  productDetailInclude,
  productDto,
  productInclude,
} from '../lib/serialize'

export const CatalogService = {
  /** Lista productos activos con filtros simples y paginación. */
  async listProducts(input: {
    category?: string
    store?: string
    domain?: string
    page: number
    limit: number
  }) {
    const where: Prisma.ProductWhereInput = { status: 'active' }

    if (input.store) {
      where.store = {
        OR: [{ id: input.store }, { slug: input.store }, { storeOrigin: input.store }],
      }
    }
    if (input.category) {
      where.category = {
        OR: [{ id: input.category }, { slug: input.category }, { name: input.category }],
      }
    }
    if (input.domain) where.domain = input.domain

    const skip = (input.page - 1) * input.limit
    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: input.limit,
      }),
    ])

    return {
      items: products.map(productDto),
      total,
      page: input.page,
      limit: input.limit,
      totalPages: Math.ceil(total / input.limit),
    }
  },

  /** Devuelve el detalle de un producto o 404. */
  async getProduct(id: string) {
    const product = await prisma.product.findUnique({
      where: { id },
      include: productDetailInclude,
    })

    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Producto no encontrado.')
    }

    return productDetailDto(product)
  },

  /** Lista las tiendas disponibles. */
  async listStores() {
    const stores = await prisma.store.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        storeOrigin: true,
      },
    })

    return { items: stores }
  },

  /** Lista categorías con su conteo de productos activos. */
  async listCategories() {
    const categories = await prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    })

    return {
      items: categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
        parentId: category.parentId,
        domain: category.domain,
        productCount: category._count.products,
      })),
    }
  },
}
