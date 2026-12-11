import type { Request, Response } from 'express'
import { sendSuccess as send } from '../../utils/httpResponse'
import * as service from './notifications.service'
import { notificationParamsSchema, notificationsQuerySchema, pushTokenSchema } from './notifications.validator'
import * as pushService from './push-notification.service'

export const list = async (req: Request, res: Response) =>
  send(res, await service.list(req.user!.id, notificationsQuerySchema.parse(req.query)))

export const markRead = async (req: Request, res: Response) => {
  const { notificationId } = notificationParamsSchema.parse(req.params)
  send(res, await service.markRead(req.user!.id, notificationId))
}

export const markAllRead = async (req: Request, res: Response) =>
  send(res, await service.markAllRead(req.user!.id))

export const registerPushToken = async (req: Request, res: Response) => {
  const { token } = pushTokenSchema.parse(req.body)
  send(res, await pushService.registerToken(req.user!.id, token))
}

export const unregisterPushToken = async (req: Request, res: Response) => {
  const { token } = pushTokenSchema.parse(req.body)
  send(res, await pushService.unregisterToken(req.user!.id, token))
}
