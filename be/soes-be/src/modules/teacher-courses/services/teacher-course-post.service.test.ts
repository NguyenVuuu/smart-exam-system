import assert from 'node:assert/strict'
import Module from 'node:module'
import { test } from 'node:test'

test('attachment and post removal fail before database changes when S3 deletion fails', async context => {
  const paths = ['../repositories/teacher-course-post.repository', '../../../services/storage.service', '../mappers/teacher-course.mapper']
  const ids = paths.map(name => require.resolve(name))
  const original = ids.map(id => require.cache[id])
  const serviceId = require.resolve('./teacher-course-post.service')
  let storageUnavailable = true
  const events: string[] = []
  const fixtures = [{
    findOwnedPost: async () => ({ id: 'post', courseOffering: { code: 'JAVA101-HK1' }, attachments: [{ id: 'attachment', storagePath: 'course/post-attachments/file.pdf' }] }),
    deletePost: async () => { events.push('db-delete') },
    updatePost: async () => { events.push('db-update'); return { id: 'post' } },
  }, {
    removeObjectsFromBucket: async () => {
      events.push('s3-delete')
      if (storageUnavailable) throw new Error('S3 unavailable')
    },
  }, { toPostDto: (row: unknown) => row }]
  ids.forEach((id, index) => { const stub = new Module(id); stub.exports = fixtures[index]; require.cache[id] = stub })
  context.after(() => {
    ids.forEach((id, index) => {
      if (original[index]) require.cache[id] = original[index]
      else delete require.cache[id]
    })
    delete require.cache[serviceId]
  })
  const service = await import('./teacher-course-post.service')
  const update = { title: 'Post', content: 'Body', status: 'PUBLISHED' as const, removedAttachmentIds: ['attachment'] }
  await assert.rejects(service.remove('teacher', 'course', 'post'), /S3 unavailable/)
  await assert.rejects(service.update('teacher', 'course', 'post', update, []), /S3 unavailable/)
  assert.deepEqual(events, ['s3-delete', 's3-delete'])
  await assert.rejects(service.update('teacher', 'course', 'post', { ...update, removedAttachmentIds: ['another-post-file'] }, []), /Attachment not found/)
  assert.equal(events.length, 2)
  storageUnavailable = false
  await service.remove('teacher', 'course', 'post')
  await service.update('teacher', 'course', 'post', update, [])
  assert.deepEqual(events.slice(2), ['s3-delete', 'db-delete', 's3-delete', 'db-update'])
})
