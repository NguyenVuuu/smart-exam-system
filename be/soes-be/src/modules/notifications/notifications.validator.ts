import { z } from 'zod'
import { paginationFields } from '../../utils/pagination'

export const notificationsQuerySchema = z.object({
  ...paginationFields,
})

export const notificationParamsSchema = z.object({
  notificationId: z.string().uuid(),
})

export const pushTokenSchema = z.object({
  token: z.string().trim().min(10).max(255),
})

export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>
