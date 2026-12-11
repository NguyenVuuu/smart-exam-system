import redis from '../../lib/redis'
import { logger } from '../../lib/logger'

const USER_TOKENS_PREFIX = 'push:tokens:user:'
const TOKEN_OWNER_PREFIX = 'push:token:owner:'
const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60 // 30 days
const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send'
const EXPO_TOKEN_REGEX = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/

export interface PushPayload {
  title: string
  body: string
  data?: Record<string, unknown>
}

export function isValidExpoPushToken(token: string): boolean {
  return EXPO_TOKEN_REGEX.test(token.trim())
}

export async function registerToken(userId: string, rawToken: string): Promise<{ registered: boolean }> {
  const token = rawToken.trim()
  if (!isValidExpoPushToken(token)) return { registered: false }

  const ownerKey = `${TOKEN_OWNER_PREFIX}${token}`
  const userKey = `${USER_TOKENS_PREFIX}${userId}`

  try {
    // If another account previously logged in on this device, detach token from that user first
    const previousUserId = await redis.get(ownerKey)
    if (previousUserId && previousUserId !== userId) {
      await redis.srem(`${USER_TOKENS_PREFIX}${previousUserId}`, token)
    }
    await redis
      .multi()
      .sadd(userKey, token)
      .expire(userKey, TOKEN_TTL_SECONDS)
      .set(ownerKey, userId, 'EX', TOKEN_TTL_SECONDS)
      .exec()
    return { registered: true }
  } catch (error) {
    logger.warn('Failed to register push token in Redis', { userId, error: String(error) })
    return { registered: false }
  }
}

export async function unregisterToken(userId: string, rawToken: string): Promise<{ removed: boolean }> {
  const token = rawToken.trim()
  if (!token) return { removed: false }

  const ownerKey = `${TOKEN_OWNER_PREFIX}${token}`
  const userKey = `${USER_TOKENS_PREFIX}${userId}`

  try {
    const owner = await redis.get(ownerKey)
    const pipeline = redis.multi().srem(userKey, token)
    if (owner === userId) pipeline.del(ownerKey)
    await pipeline.exec()
    return { removed: true }
  } catch (error) {
    logger.warn('Failed to unregister push token in Redis', { userId, error: String(error) })
    return { removed: false }
  }
}

async function getTokensForUsers(userIds: string[]): Promise<Array<{ userId: string; token: string }>> {
  const uniqueIds = [...new Set(userIds.filter(Boolean))]
  if (!uniqueIds.length) return []

  const results: Array<{ userId: string; token: string }> = []
  try {
    const pipeline = redis.pipeline()
    uniqueIds.forEach((uid) => pipeline.smembers(`${USER_TOKENS_PREFIX}${uid}`))
    const replies = await pipeline.exec()
    if (!replies) return []

    replies.forEach(([err, members], idx) => {
      if (err || !Array.isArray(members)) return
      const uid = uniqueIds[idx]
      for (const token of members) {
        if (typeof token === 'string' && isValidExpoPushToken(token)) {
          results.push({ userId: uid, token })
        }
      }
    })
  } catch (error) {
    logger.warn('Failed to read push tokens from Redis', { error: String(error) })
  }
  return results
}

export async function sendMessages(
  items: Array<{ userId: string; payload: PushPayload }>,
): Promise<void> {
  if (!items.length) return
  const payloadByUser = new Map<string, PushPayload>()
  for (const item of items) {
    if (item.userId) payloadByUser.set(item.userId, item.payload)
  }
  const entries = await getTokensForUsers([...payloadByUser.keys()])
  if (!entries.length) return

  // Expo Push API accepts up to 100 messages per request
  for (let i = 0; i < entries.length; i += 100) {
    const chunk = entries.slice(i, i + 100)
    const messages = chunk.map(({ userId, token }) => {
      const payload = payloadByUser.get(userId)!
      return {
        to: token,
        sound: 'default',
        priority: 'high',
        channelId: 'default',
        title: payload.title,
        body: payload.body,
        data: payload.data ?? {},
      }
    })

    try {
      const response = await fetch(EXPO_PUSH_ENDPOINT, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
      })

      if (!response.ok) {
        logger.warn('Expo Push API returned non-OK status', { status: response.status })
        continue
      }

      const json = (await response.json()) as {
        data?: Array<{ status?: string; details?: { error?: string } }>
      }
      const tickets = Array.isArray(json.data) ? json.data : []
      for (let idx = 0; idx < tickets.length; idx++) {
        if (tickets[idx]?.status === 'error' && tickets[idx]?.details?.error === 'DeviceNotRegistered') {
          const dead = chunk[idx]
          if (dead) void unregisterToken(dead.userId, dead.token)
        }
      }
    } catch (error) {
      logger.warn('Failed to dispatch Expo push notification', { error: String(error) })
    }
  }
}

export async function sendToUsers(userIds: string[], payload: PushPayload): Promise<void> {
  await sendMessages(userIds.map((userId) => ({ userId, payload })))
}
