import { createHmac } from 'node:crypto'
import { AppError } from '../../errors/AppError'

const STUN = { urls: 'stun:stun.l.google.com:19302' }
const CREDENTIAL_LIFETIME_SECONDS = 6 * 60 * 60

export function getWebRtcConfiguration(userId: string, nowMs = Date.now()) {
  const secret = process.env.TURN_SHARED_SECRET?.trim()
  const urls = process.env.TURN_URLS?.split(',').map(value => value.trim()).filter(Boolean) ?? []
  if (!secret && !urls.length) return { iceServers: [STUN], expiresAt: null }
  if (!secret || secret.length < 32 || !urls.length || urls.some(url => !/^turns?:[a-zA-Z0-9.-]+:\d{1,5}(\?transport=(udp|tcp))?$/.test(url))) {
    throw new AppError(503, 'Live video relay configuration is unavailable')
  }

  // Stable within a five-minute window so repeated requests share Coturn's user quota.
  const expires = Math.floor(nowMs / 300_000) * 300 + CREDENTIAL_LIFETIME_SECONDS
  const identity = createHmac('sha256', secret).update(userId).digest('hex').slice(0, 24)
  const username = `${expires}:${identity}`
  const credential = createHmac('sha1', secret).update(username).digest('base64')
  return {
    iceServers: [STUN, { urls, username, credential }],
    expiresAt: new Date(expires * 1000).toISOString(),
  }
}
