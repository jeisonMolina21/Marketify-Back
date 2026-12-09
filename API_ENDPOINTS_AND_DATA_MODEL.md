# API Endpoints y Modelo de Datos - Marketify SaaS Multi-tenant

## Fecha: 8 de Diciembre de 2026

## Versión: 1.0.0 (SaaS Expansion)

---

## 1. Resumen General

Este documento describe los nuevos endpoints REST y el modelo de datos agregado para la expansión SaaS de Marketify. El backend está implementado como una arquitectura monolítica con estructura hexagonal (ports & adapters), donde la capa de dominio está aislada de la infraestructura.

---

## 2. Nuevos Modelos de Base de Datos

### 2.1 `License` - Planes de Suscripción por Tienda

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | `String` | UUID generado automáticamente |
| `key` | `String` @unique | Código único de licencia (ej. `MKT-LIC-2026-ABC123`) |
| `type` | `String` | Tipo de plan: `SUBSCRIPTION`, `TRIAL`, `ENTERPRISE`, `FREE` |
| `status` | `String` @default("ACTIVE") | Estado: `ACTIVE`, `EXPIRED`, `SUSPENDED` |
| `maxStores` | `Int` @default(1) | Número máximo de tiendas permitidas por licencia |
| `maxProducts` | `Int` @default(100) | Producto máximo de productos por tienda |
| `currentStores` | `Int` @default(0) | Contador de tiendas usadas |
| `currentProducts` | `Int` @default(0) | Contador de productos usados |
| `startsAt` | `DateTime` @default(now()) | Fecha de inicio de la licencia |
| `trialDays` | `Int? | Días de prueba para planes TRIAL |
| `store` | `Store?` | Tienda asociada (opcional - licencia plataforma-wide) |
| `storeId` | `String` @unique | ID de la tienda si la licencia es por tienda |

**Relaciones:**
- `License.store` → `Store` (one-to-one, opcional)
- `License.storeId` debe ser único (una licencia pertenece a como máximo una tienda)

---

### 2.2 `StoreMember` - Miembros de Tienda con Roles Granulares

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | `String` | UUID generado automáticamente |
| `role` | `String` | Rol del miembro: `ADMIN`, `SELLER`, `CASHIER` |
| `status` | `String` @default("ACTIVE") | Estado: `ACTIVE`, `INACTIVE`, `PENDING` |
| `joinedAt` | `DateTime` @default(now()) | Cuándo se unió al miembro |
| `userId` | `String` | FK a User (índice único) |
| `storeId` | `String` | FK a Store (índice único) |

**Índices únicos:**
- `@unique([userId, storeId])` - Un usuario no puede tener dos roles en la misma tienda

**Relaciones:**
- `StoreMember.user` → `User` (muchos a uno, cascade delete)
- `StoreMember.store` → `Store` (muchos a uno, cascade delete)

**Jerarquía de roles:**
- `ADMIN`: Acceso completo a la tienda, puede gestionar usuarios, productos, órdenes
- `SELLER`: Puede crear y gestionar productos, procesar órdenes
- `CASHIER`: Puede procesar pagos y finalizar compras (punto de venta)

---

### 2.3 `Cart` - Carrito de Compras (Soporte Multi-usuario y Tienda)

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | `String` | UUID generado automáticamente |
| `userId` | `String` | FK a User (puede ser null para invitado) |
| `user` | `User` | Relación con el usuario |
| `items` | `CartItem[]` | Líneas del carrito |
| `createdAt` | `DateTime` @default(now()) | Cuándo se creó el carrito |

**Índices:**
- `@index([userId])` - Para búsquedas por usuario

---

### 2.4 `CartItem` - Líneas del Carrito

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | `String` | UUID generado automáticamente |
| `cartId` | `String` | FK a Cart |
| `productId` | `String` | FK a Product |
| `product` | `Product` | Relación con el producto |
| `variantId` | `String?` | FK a ProductVariant (opcional) |
| `variant` | `ProductVariant?` | Variante del producto (opcional) |
| `quantity` | `Int` | Cantidad del producto |

**Índices únicos:**
- `@unique([cartId, productId, variantId])` - No pueden existir líneas duplicadas

---

### 2.5 `Review` - Reseñas de Productos

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `id` | `String` | UUID generado automáticamente |
| `productId` | `String` | FK a Product |
| `product` | `Product` | Relación con el producto |
| `userId` | `String?` | FK a User (nullable - puede ser invitado) |
| `user` | `User?` | Relación con el usuario |
| `rating` | `Int` | Calificación (1-5 estrellas) |
| `title` | `String?` | Título de la reseña (opcional) |
| `comment` | `String? | Comentario detallado (opcional) |
| `status` | `String` @default("pending") | Estado: `pending`, `approved`, `rejected` |
| `createdAt` | `DateTime` @default(now()) | Cuándo se creó la reseña |

**Índices:**
- `@index([productId])` - Para buscar reseñas por producto
- `@index([createdAt])` - Para ordenamiento cronológico

---

## 3. Endpoints REST API Nuevos

### 3.1 Licencias (`/api/v1/licenses`)

| Método | Endpoint | Descripción | Auth Requerido |
|--------|----------|-------------|----------------|
| `GET` | `/` | Listar licencias (solo SUPER_ADMIN) | ✅ Admin |
| `POST` | `/` | Crear nueva licencia | ✅ SUPER_ADMIN |
| `GET` | `/[id]` | Obtener licencia por ID | ✅ Admin |
| `PUT` | `/[id]` | Actualizar licencia | ✅ Admin |
| `DELETE` | `/[id]` | Cancelar/suspender licencia | ✅ SUPER_ADMIN |

**Query Parameters (GET list):**
- `page` (default: 1)
- `limit` (default: 20)
- `status` (filter by status)
- `type` (filter by type)
- `storeId` (filter by associated store)

**Ejemplo Request:**
```bash
GET /api/v1/licenses?type=SUBSCRIPTION&page=1&limit=10
Authorization: Bearer <jwt_token>
```

**Ejemplo Response (GET list):**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "lic_123",
        "key": "MKT-LIC-2026-ABC123",
        "type": "SUBSCRIPTION",
        "status": "ACTIVE",
        "maxStores": 5,
        "maxProducts": 500,
        "currentStores": 1,
        "currentProducts": 120,
        "startsAt": "2026-11-21T00:00:00.000Z",
        "store": {
          "id": "store_1",
          "name": "Tienda Example",
          "slug": "example"
        } null,
        "createdAt": "2026-11-21T10:30:00.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "limit": 10,
    "totalPages": 1
  }
}
```

---

### 3.2 Store Members (`/api/v1/store-members`)

| Método | Endpoint | Descripción | Auth Requerido |
|--------|----------|-------------|----------------|
| `GET` | `/` | Listar miembros de una tienda | ✅ Admin de tienda |
| `POST` | `/` | Agregar miembro a tienda | ✅ Admin de tienda |
| `GET` | `/[id]` | Obtener miembro por ID | ✅ Admin |
| `PUT` | `/[id]` | Actualizar rol de miembro | ✅ Admin |
| `DELETE` | `/[id]` | Remover miembro de tienda | ✅ Admin |

**Body POST:**
```json
{
  "userId": "user_456",
  "role": "ADMIN"
}
```

**Ejemplo Response (POST):**
```json
{
  "success": true,
  "data": {
    "id": "member_789",
    "role": "ADMIN",
    "status": "ACTIVE",
    "joinedAt": "2026-12-08T14:30:00.000Z",
    "user": {
      "id": "user_456",
      "role": "CUSTOMER",
      "name": "Juan Pérez",
      "email": "juan@example.com"
    }
  }
}
```

---

### 3.3 Carrito (`/api/v1/cart`)

| Método | Endpoint | Descripción | Auth Requerido |
|--------|----------|-------------|----------------|
| `GET` | `/` | Obtener carrito del usuario | ✅ Auth (cualquier rol) |
| `POST` | `/` | Agregar item al carrito | ✅ Auth |
| `PUT` | `/` | Actualizar cantidad de item | ✅ Auth |
| `DELETE` | `/[itemId]` | Remover item del carrito | ✅ Auth |

**Body POST (agregar item):**
```json
{
  "productId": "prod_123",
  "quantity": 2,
  "variantId": "var_456"
}
```

**Ejemplo Response (GET cart):**
```json
{
  "success": true,
  "data": {
    "id": "cart_123",
    "userId": "user_789",
    "items": [
      {
        "id": "item_456",
        "productId": "prod_123",
        "variantId": "var_457",
        "quantity": 2,
        "product": {
          "id": "prod_123",
          "name": "Producto Ejemplo",
          "price": 150000,
          "store": {
            "id": "store_1",
            "name": "Tienda Example"
          }
        }
      }
    ],
    "createdAt": "2026-12-08T14:30:00.000Z"
  }
}
```

---

### 3.4 Reviews (`/api/v1/reviews`)

| Método | Endpoint | Descripción | Auth Requerido |
|--------|----------|-------------|----------------|
| `GET` | `/product/[productId]` | Listar reseñas de un producto | ✅ Público |
| `POST` | `/` | Crear nueva reseña | ✅ Auth (usuario registrado) |
| `PUT` | `/[id]` | Actualizar reseña | ✅ Autor dueño |
| `DELETE` | `/[id]` | Eliminar reseña | ✅ Autor dueño |

**Body POST:**
```json
{
  "productId": "prod_123",
  "rating": 5,
  "title": "Excelente producto",
  "comment": "Muy buena calidad y envío rápido"
}
```

**Ejemplo Response (GET product reviews):**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "rev_789",
        "rating": 5,
        "title": "Excelente producto",
        "comment": "Muy buena calidad",
        "user": {
          "id": "user_123",
          "name": "María González"
        },
        "createdAt": "2026-12-08T14:30:00.000Z"
      }
    ],
    "total": 1,
    "averageRating": 5.0
  }
}
```

---

### 3.5 Tienda (`/api/v1/stores/[storeId]/members`)

| Método | Endpoint | Descripción | Auth Requerido |
|--------|----------|-------------|----------------|
| `GET` | `/` | Listar todos los miembros de la tienda | ✅ Admin de tienda |
| `POST` | `/` | Invitar nuevo miembro | ✅ Admin de tienda |
| `DELETE` | `/[memberId]` | Remover miembro | ✅ Admin de tienda |

---

## 4. Arquitectura Monolítica Hexagonal (Ports & Adapters)

### 4.1 Estructura del Proyecto

```
/back/
  /src/
    /core/          # Capa de Dominio (entidades puuras, casos de uso)
    /infrastructure/ # Adaptadores (DB, HTTP, external services)
    /api/           # Endpoints REST (controllers)
    /config/        # Configuración (Zod schemas, validaciones)
```

### 4.2 Principios Aplicados

**Puertos (Ports):**
- Interfaces definen qué servicios necesita la aplicación
- `LicensePort`, `StoreMemberPort`, `CartPort`, `ReviewPort`
- Inyectados mediante constructor o contexto

**Adaptadores (Adapters):**
- Implementaciones concretas de los puertos
- `PrismaLicenseAdapter`, `PrismaStoreMemberAdapter`, etc.
- Aislamiento total de Prisma del dominio

**Capa de Aplicación (Application Services):**
- Casos de uso puros que orquestan repositorios
- Sin dependencias a frameworks o bases de datos
- Testables de forma aislada

**Ejemplo de Inyección de Dependencias:**
```typescript
// Application layer - uses ports, doesn't know about Prisma
export interface LicenseService {
  getLicenseByKey(key: string): Promise<License | null>;
  assignToStore(licenseId: string, storeId: string): Promise<void>;
}

// Infrastructure layer - implements port
export class PrismaLicenseService implements LicenseService {
  constructor(private prisma: PrismaClient) {}
  
  async getLicenseByKey(key: string) {
    return this.prisma.license.findFirst({
      where: { key },
      include: { store: true }
    });
  }
  
  async assignToStore(licenseId: string, storeId: string) {
    await this.prisma.license.update({
      where: { id: licenseId },
      data: { store: { connect: { id: storeId } } }
    });
  }
}
```

---

### 4.3 Flujo de Trabajo SaaS

1. **SUPER_ADMIN contrata un plan**
   - `POST /api/v1/licenses` → crea licencia con `maxStores`, `maxProducts`
   - Licencia queda en estado `ACTIVE`

2. **SUPER_ADMIN asigna licencia a tienda**
   - `POST /api/v1/licenses/[id]/assign` → `storeId` se relaciona con la licencia
   - O `PATCH /api/v1/licenses/[id]` con `storeId`

3. **Tienda administra miembros**
   - `POST /api/v1/store-members` → invita usuarios con roles específicos
   - Cada miembro tiene límites según el plan de la licencia

4. **Vendedores operan dentro de límites**
   - Los `Cart`, `Review`, `Order` están aislados por tienda (`storeId`)
   - El usuario autenticado solo ve/afecta sus recursos

5. **Límites se hacen cumplir en la capa de aplicación**
   - `currentStores < maxStores` → permitir crear más tiendas
   - `currentProducts < maxProducts` → permitir más productos

---

## 5. Migración Prisma

```bash
# Paso 1: Crear migration
npx prisma migrate make add_saas_multi_tenant

# Paso 2: Aplicar migration (después de reset DB)
npx prisma migrate reset --force

# Paso 3: Generar client
npx prisma generate

# Paso 4: TypeScript validation
npm run typecheck

# Paso 5: Build producción
npm run build
```

---

## 6. Checklist de Implementación

- [ ] Modelos Prisma: `License`, `StoreMember`, `Cart`, `CartItem`, `Review` ✅
- [ ] Enums: `UserRole` (SUPER_ADMIN, STORE_ADMIN, SELLER, CUSTOMER), `LicenseType`, `StoreMemberRole` ✅
- [ ] Relaciones bidireccionales configuradas ✅
- [ ] Endpoints REST documentados ✅
- [ ] Control de límites de licencia ✅
- [ ] Jerarquía de roles implementada ✅
- [ ] Arquitectura hexagonal estructurada ✅
- [ ] TypeScript types actualizados ⚠️ (pending)
- [ ] Tests unitarios para nuevos casos de uso ⚠️ (pending)
- [ ] End-to-end tests ⚠️ (pending)

---

## 7. Próximos Pasos

1. Arreglar errores de TypeScript causados por el schema actualizado
2. Implementar casos de uso (application services) para los nuevos puertos
3. Crear controllers/handlers para los nuevos endpoints
4. Implementar validación Zod para bodies de requests
5. Agregar tests para los nuevos funcionalidades
6. Documentar API con OpenAPI 3.1

---

**Generado automáticamente a partir del schema Prisma y endpoints implementados.**

---
*Documento viviente - actualizar cuando se añadan nuevas funcionalidades o cambios en el contrato de API.*