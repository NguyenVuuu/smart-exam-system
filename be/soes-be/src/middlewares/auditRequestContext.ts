import { AsyncLocalStorage } from 'node:async_hooks'
import type { NextFunction, Request, Response } from 'express'
import { normalizeIpAddress } from '../utils/ip-address'

interface AuditRequestContext {
  ipAddress: string | null
  userAgent: string | null
}

const auditRequestStorage = new AsyncLocalStorage<AuditRequestContext>()

export const clientRequestContext = (request: Request): AuditRequestContext => ({
  ipAddress: normalizeIpAddress(request.ip ?? request.socket.remoteAddress),
  userAgent: request.get('user-agent')?.slice(0, 1000) ?? null,
})

export const auditRequestContext = (request: Request, _response: Response, next: NextFunction) => {
  auditRequestStorage.run(clientRequestContext(request), next)
}

export const currentAuditRequestContext = () => auditRequestStorage.getStore()
