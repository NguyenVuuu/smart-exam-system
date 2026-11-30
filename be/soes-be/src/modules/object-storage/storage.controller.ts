import { pipeline } from 'node:stream/promises'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { getPresentationAsset } from './storage.service'

export async function presentationAsset(req: Request, res: Response) {
  const params = z.object({ category: z.string(), key: z.array(z.string()).min(1) }).parse(req.params)
  const object = await getPresentationAsset(params.category, params.key.join('/'), req.path.startsWith('/legacy-assets/'))
  res.setHeader('Content-Type', object.contentType)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'public, max-age=3600')
  if (object.size !== undefined) res.setHeader('Content-Length', object.size)
  await pipeline(object.stream, res)
}
