/**
 * Cola de notificaciones salientes hacia n8n (email/WhatsApp).
 *
 * Se persisten en SQLite para no perder eventos si el webhook está caído. Un
 * worker periódico reintenta con límite de intentos.
 */
import { env } from './env'
import { prisma } from './prisma'

export type NotificationChannel = 'email' | 'whatsapp' | 'webhook'

export interface NotificationInput {
  channel: NotificationChannel
  template: string
  recipient: string
  data: Record<string, unknown>
}

/** Encola una notificación para entrega asíncrona. */
export async function enqueueNotification(input: NotificationInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        type: input.channel,
        channel: input.channel,
        template: input.template,
        recipient: input.recipient,
        payload: JSON.stringify(input.data),
      },
    })
  } catch (error) {
    console.error('[notifications] no se pudo encolar', error)
  }
}

/** Procesa un lote de notificaciones pendientes. */
export async function processPendingNotifications(limit = 20): Promise<number> {
  const pending = await prisma.notification.findMany({
    where: { status: 'PENDING' },
    orderBy: { createdAt: 'asc' },
    take: limit,
  })

  for (const notification of pending) {
    if (!env.n8nWebhookUrl) {
      await prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: 'SKIPPED',
          lastError: 'N8N_WEBHOOK_URL no configurado',
          attempts: { increment: 1 },
        },
      })
      continue
    }

    try {
      const response = await fetch(env.n8nWebhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: notification.id,
          channel: notification.channel,
          template: notification.template,
          recipient: notification.recipient,
          data: JSON.parse(notification.payload) as unknown,
        }),
        signal: AbortSignal.timeout(5_000),
      })

      if (!response.ok) {
        throw new Error(`n8n respondió ${response.status}`)
      }

      await prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          attempts: { increment: 1 },
          lastError: null,
        },
      })
    } catch (error) {
      const attempts = notification.attempts + 1
      await prisma.notification.update({
        where: { id: notification.id },
        data: {
          attempts,
          status: attempts >= 5 ? 'FAILED' : 'PENDING',
          lastError: error instanceof Error ? error.message.slice(0, 500) : 'Error desconocido',
        },
      })
    }
  }

  return pending.length
}

/** Inicia el worker periódico y devuelve la función para detenerlo. */
export function startNotificationWorker(intervalMs = 30_000): () => void {
  const timer = setInterval(() => {
    void processPendingNotifications().catch((error) => {
      console.error('[notifications] worker', error)
    })
  }, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}
