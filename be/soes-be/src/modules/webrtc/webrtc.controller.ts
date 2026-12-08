import type { Request, Response } from 'express'
import { UnauthorizedError } from '../../errors/AppError'
import { getWebRtcConfiguration } from './webrtc.service'

export async function configuration(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new UnauthorizedError()
  res.setHeader('Cache-Control', 'no-store')
  res.json({ success: true, data: getWebRtcConfiguration(req.user.id) })
}
