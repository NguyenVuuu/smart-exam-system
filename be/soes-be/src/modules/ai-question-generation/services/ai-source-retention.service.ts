import { createHash, randomUUID } from 'node:crypto'
import { AI_SOURCE_RETENTION_MS, s3Config, storageBuckets } from '../../../config/storage'
import redis from '../../../lib/redis'
import { AppError } from '../../../errors/AppError'
import { deleteS3Objects, headS3Object, listS3Objects } from '../../../lib/s3'
import { fileObjectKey } from '../../../services/storage.service'
import { logger } from '../../../lib/logger'

const LEASE_MS = 10 * 60 * 1000
const sourceKey = /^ai-source-files\/teachers\/[^/]+\/subjects\/[^/]+\/ai-source-files\/[^/]+$/
const acquireReader = `
  if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
  redis.call('ZADD', KEYS[1], ARGV[1], ARGV[2])
  redis.call('PEXPIRE', KEYS[1], ARGV[3])
  return 1`
const acquireDeletion = `
  redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
  if redis.call('ZCARD', KEYS[1]) > 0 then return 0 end
  return redis.call('SET', KEYS[2], ARGV[2], 'NX', 'PX', ARGV[3]) and 1 or 0`
const releaseDeletion = `
  if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
  return 0`

function leaseKeys(key: string) {
  const hash = createHash('sha256').update(key).digest('hex')
  const prefix = `ai-source:{${hash}}`
  return [`${prefix}:readers`, `${prefix}:deleting`]
}

export async function listRecentAiSourceObjectNames(folder: string) {
  const prefix = `${fileObjectKey(storageBuckets.aiSourceFiles, folder)}/`
  const cutoff = Date.now() - AI_SOURCE_RETENTION_MS
  const names = new Set<string>()
  for await (const object of listS3Objects(s3Config.filesBucket, prefix)) {
    const name = object.Key!.slice(prefix.length)
    if (name && !name.includes('/') && object.LastModified && object.LastModified.getTime() > cutoff) names.add(name)
  }
  return names
}

export async function withAiSourceFiles<T>(paths: string[], work: () => Promise<T>): Promise<T> {
  if (!paths.length) return work()
  const leases: string[] = []
  const token = randomUUID()
  const renew = async () => {
    for (const key of leases) {
      await redis.zadd(key, 'XX', Date.now() + LEASE_MS, token)
      await redis.pexpire(key, LEASE_MS * 2)
    }
  }
  let timer: NodeJS.Timeout | undefined
  try {
    for (const path of new Set(paths)) {
      const key = fileObjectKey(storageBuckets.aiSourceFiles, path)
      if (!sourceKey.test(key)) throw new AppError(400, 'Invalid AI source path')
      const keys = leaseKeys(key)
      const acquired = await redis.eval(acquireReader, 2, ...keys, Date.now() + LEASE_MS, token, LEASE_MS * 2)
      if (acquired !== 1) throw new AppError(409, 'AI source file is being removed; please upload it again')
      leases.push(keys[0]!)
      const object = await headS3Object(s3Config.filesBucket, key)
      if (!object?.LastModified || object.LastModified.getTime() <= Date.now() - AI_SOURCE_RETENTION_MS) {
        throw new AppError(410, 'AI source file has expired or is unavailable; please upload it again')
      }
    }
    timer = setInterval(() => {
      void renew().catch(error => logger.warn('AI source lease renewal failed', { error: String(error) }))
    }, 60_000)
    timer.unref()
    return await work()
  } finally {
    if (timer) clearInterval(timer)
    await Promise.all(leases.map(key => redis.zrem(key, token))).catch(error => {
      logger.warn('AI source lease release failed', { error: String(error) })
    })
  }
}

export async function purgeExpiredAiSources(now = new Date()) {
  if (!s3Config.filesBucket) return { deleted: 0, skipped: 0 }
  const cutoff = now.getTime() - AI_SOURCE_RETENTION_MS
  let deleted = 0
  let skipped = 0
  for await (const object of listS3Objects(s3Config.filesBucket, 'ai-source-files/teachers/')) {
    const key = object.Key!
    if (!sourceKey.test(key) || !object.LastModified || object.LastModified.getTime() > cutoff) continue
    const result = await removeSource(key, cutoff)
    if (result === 'DELETED') deleted++
    if (result === 'BUSY') skipped++
  }
  return { deleted, skipped }
}

export async function deleteAiSourceFile(path: string) {
  const key = fileObjectKey(storageBuckets.aiSourceFiles, path)
  if (!sourceKey.test(key)) throw new AppError(400, 'Invalid AI source path')
  if (await removeSource(key) === 'BUSY') {
    throw new AppError(409, 'File đang được AI xử lý. Vui lòng xóa sau khi hoàn tất.')
  }
  return { removed: true }
}

async function removeSource(key: string, cutoff?: number) {
  const keys = leaseKeys(key)
  const token = randomUUID()
  const acquired = await redis.eval(acquireDeletion, 2, ...keys, Date.now(), token, LEASE_MS)
  if (acquired !== 1) return 'BUSY'
  try {
    if (cutoff !== undefined) {
      const current = await headS3Object(s3Config.filesBucket, key)
      if (!current?.LastModified || current.LastModified.getTime() > cutoff) return 'SKIPPED'
    }
    await deleteS3Objects(s3Config.filesBucket, [key])
    return 'DELETED'
  } finally {
    await redis.eval(releaseDeletion, 1, keys[1]!, token)
  }
}
