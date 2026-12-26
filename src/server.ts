import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import { CatalogService } from './services/catalogService'
import { SearchService } from './services/searchService'
import { DeliveryService } from './services/deliveryService'
import { AuthService, publicUser, tokenPayload } from './services/authService'
import { AppError } from './lib/errors'
import { env } from './lib/env'
import { requireRole } from './lib/rbac'
import { startNotificationWorker } from './lib/notifications'
import { ROLE_VALUES, storeOriginSchema, type AuthUser } from './types/domain'

const app = Fastify({ logger: { level: env.logLevel } })

app.register(cors, { origin: env.corsOrigins })
// La API no renderiza HTML; desactivamos CSP para no bloquear la UI de Swagger.
app.register(helmet, { contentSecurityPolicy: false })
app.register(jwt, {
  secret: env.jwtSecret,
  sign: { expiresIn: env.jwtExpiresIn },
})
app.register(rateLimit, { max: 200, timeWindow: '1 minute' })

app.setErrorHandler((error, request, reply) => {
  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      success: false,
      error: {
        code: error.code,
        message: error instanceof Error ? error.message : String(error),
        details: error.details,
      },
    })
  }

  const statusCode = (error as { statusCode?: unknown }).statusCode
  if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
    return reply.status(statusCode).send({
      success: false,
      error: {
        code: (error as { code?: string }).code ?? 'REQUEST_ERROR',
        message: error instanceof Error ? error.message : String(error),
      },
    })
  }

  request.log.error(error)
  return reply.status(500).send({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Error interno del servidor.',
    },
  })
})

const authRateLimit = { config: { rateLimit: { max: 8, timeWindow: '15 minutes' } } }

app.get('/health', async () => {
  return { status: 'ok', timestamp: new Date().toISOString() }
})

app.get('/api/v1/products', async (request) => {
  const query = request.query as Record<string, string>
  return CatalogService.listProducts({
    category: query.category,
    store: query.store,
    domain: query.domain,
    page: Number(query.page || 1),
    limit: Number(query.limit || 20),
  })
})

app.get('/api/v1/products/:id', async (request) => {
  const { id } = request.params as { id: string }
  return CatalogService.getProduct(id)
})

app.get('/api/v1/stores', async () => {
  return CatalogService.listStores()
})

app.get('/api/v1/categories', async () => {
  return CatalogService.listCategories()
})

app.get('/api/v1/search', async (request) => {
  const query = request.query as { q?: string; category?: string; store?: string }
  const store = storeOriginSchema.safeParse(query.store)
  return SearchService.search({
    query: query.q || '',
    filters: {
      category: query.category || 'all',
      storeOrigin: store.success ? store.data : 'all',
      onlyInStock: false,
    },
    page: 1,
    limit: 20,
  })
})

app.post('/api/v1/delivery/quotes', async (request) => {
  return DeliveryService.quote(request.body)
})

app.post('/api/v1/auth/register', authRateLimit, async (request, reply) => {
  const user = await AuthService.register(request.body)
  const token = app.jwt.sign(tokenPayload(user), { expiresIn: env.jwtExpiresIn })
  return reply.status(201).send({
    success: true,
    data: {
      user: publicUser(user),
      token,
    },
  })
})

app.post('/api/v1/auth/login', authRateLimit, async (request) => {
  const user = await AuthService.login(request.body)
  const token = app.jwt.sign(tokenPayload(user), { expiresIn: env.jwtExpiresIn })
  return {
    success: true,
    data: {
      user: publicUser(user),
      token,
    },
  }
})

app.get('/api/v1/auth/me', { preHandler: requireRole(...ROLE_VALUES) }, async (request) => {
  const { sub } = request.user as AuthUser
  const me = await AuthService.getMe(sub)
  return { success: true, data: me }
})

const start = async () => {
  try {
    if (env.docsEnabled) {
      await app.register(swagger, {
        mode: 'dynamic',
        openapi: {
          info: {
            title: 'Marketify API',
            description: 'Catálogo, búsqueda, cotizaciones y autenticación de Marketify.',
            version: '1.0.0',
          },
          servers: [{ url: '/' }],
          components: {
            securitySchemes: {
              bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            },
          },
        },
      })
      await app.register(swaggerUi, { routePrefix: '/docs' })
    }

    let stopWorker: (() => void) | null = null
    app.addHook('onClose', async () => {
      stopWorker?.()
    })
    await app.listen({ port: env.port, host: env.host })
    stopWorker = startNotificationWorker()
    app.log.info(`Server listening on http://localhost:${env.port}`)
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()
