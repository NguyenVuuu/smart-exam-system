import assert from 'node:assert/strict'
import Module from 'node:module'
import { test } from 'node:test'
import { AI_SOURCE_RETENTION_MS } from '../../../config/storage'

test('retention uses upload age, excludes other folders, protects active readers and retries failed deletions', async context => {
  const paths = ['../../../lib/redis', '../../../lib/s3']
  const ids = paths.map(path => require.resolve(path))
  const originals = ids.map(id => require.cache[id])
  const serviceId = require.resolve('./ai-source-retention.service')
  const bucket = process.env.AWS_S3_FILES_BUCKET
  process.env.AWS_S3_FILES_BUCKET = 'test-learning-assets'
  const now = new Date()
  const old = new Date(now.getTime() - AI_SOURCE_RETENTION_MS - 1000)
  const prefix = 'ai-source-files/teachers/teacher/subjects/subject/ai-source-files/'
  const source = `${prefix}source.pdf`
  const entries = new Map([
    [source, old], [`${prefix}fresh.pdf`, now],
    ['ai-source-files/teachers/teacher/other-file.pdf', old],
    ['course-materials/teachers/teacher/source.pdf', old],
  ])
  const readers = new Set<string>()
  const deletions = new Map<string, string>()
  const deleted: string[] = []
  let failStorage = false
  let failRedis = false
  const redis = {
    eval: async (script: string, count: number, ...args: Array<string | number>) => {
      if (failRedis) throw new Error('Redis unavailable')
      const readerKey = String(args[0])
      if (count === 1) {
        if (deletions.get(readerKey) === args[1]) deletions.delete(readerKey)
        return 1
      }
      const deleteKey = String(args[1])
      if (script.includes('ZREMRANGEBYSCORE')) {
        if (readers.has(readerKey) || deletions.has(deleteKey)) return 0
        deletions.set(deleteKey, String(args[3])); return 1
      }
      if (deletions.has(deleteKey)) return 0
      readers.add(readerKey); return 1
    },
    zrem: async (key: string) => { readers.delete(key) },
    zadd: async () => 1,
    pexpire: async () => 1,
  }
  const s3 = {
    sha256: () => 'unused-in-retention-test',
    listS3Objects: async function* (_bucket: string, root: string) {
      for (const [Key, LastModified] of entries) if (Key.startsWith(root)) yield { Key, LastModified }
    },
    headS3Object: async (_bucket: string, key: string) => entries.has(key) ? { LastModified: entries.get(key) } : null,
    deleteS3Objects: async (_bucket: string, keys: string[]) => {
      if (failStorage) throw new Error('S3 deletion failed')
      for (const key of keys) { deleted.push(key); entries.delete(key) }
    },
  }
  ids.forEach((id, index) => { const stub = new Module(id); stub.exports = index === 0 ? { default: redis, __esModule: true } : s3; require.cache[id] = stub })
  context.after(() => {
    ids.forEach((id, index) => { if (originals[index]) require.cache[id] = originals[index]; else delete require.cache[id] })
    delete require.cache[serviceId]
    if (bucket === undefined) delete process.env.AWS_S3_FILES_BUCKET
    else process.env.AWS_S3_FILES_BUCKET = bucket
  })
  const service = await import('./ai-source-retention.service')
  assert.deepEqual([...await service.listRecentAiSourceObjectNames(prefix.slice('ai-source-files/'.length, -1))], ['fresh.pdf'])
  await service.withAiSourceFiles([`${prefix}fresh.pdf`.slice('ai-source-files/'.length)], async () => {
    entries.set(`${prefix}fresh.pdf`, old)
    await assert.rejects(service.deleteAiSourceFile(`${prefix}fresh.pdf`.slice('ai-source-files/'.length)), /đang được AI xử lý/)
    assert.deepEqual(await service.purgeExpiredAiSources(now), { deleted: 1, skipped: 1 })
    assert.equal(entries.has(`${prefix}fresh.pdf`), true)
    throw new Error('AI generation failed')
  }).catch(error => assert.match(error.message, /AI generation failed/))
  assert.equal(readers.size, 0)
  assert.deepEqual(deleted, [source])
  failStorage = true
  await assert.rejects(service.purgeExpiredAiSources(now), /S3 deletion failed/)
  assert.equal(deletions.size, 0)
  failStorage = false
  failRedis = true
  await assert.rejects(service.purgeExpiredAiSources(now), /Redis unavailable/)
  assert.equal(deleted.length, 1)
  failRedis = false
  assert.deepEqual(await service.purgeExpiredAiSources(now), { deleted: 1, skipped: 0 })
  await assert.rejects(service.withAiSourceFiles([source.slice('ai-source-files/'.length)], async () => assert.fail()), /expired or is unavailable/)
  assert.equal(readers.size, 0)
  assert.equal(entries.has('course-materials/teachers/teacher/source.pdf'), true)
  assert.equal(entries.has('ai-source-files/teachers/teacher/other-file.pdf'), true)
  await assert.rejects(service.deleteAiSourceFile('teachers/teacher/other-file.pdf'), /Invalid AI source path/)
  entries.set(source, now)
  assert.deepEqual(await service.deleteAiSourceFile(source.slice('ai-source-files/'.length)), { removed: true })
  assert.equal(entries.has(source), false)
})
