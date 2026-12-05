import assert from 'node:assert/strict'
import { test } from 'node:test'
import Module from 'node:module'

test('notification fanout writes one atomic batch, deduplicates recipients and propagates failures', async context => {
  let calls = 0
  let fail = false
  const prismaId = require.resolve('../../lib/prisma')
  const repositoryId = require.resolve('./notifications.repository')
  const original = require.cache[prismaId]
  const stub = new Module(prismaId)
  stub.exports = { default: { notification: { createManyAndReturn: async (input: unknown) => {
    calls++
    if (fail) throw new Error('database rejected batch')
    const data = (input as { data: Array<{ userId: string; title: string; content: string; link: string | null }> }).data
    assert.equal(data.length, 200)
    assert.equal(new Set(data.map(row => row.userId)).size, 200)
    assert(data.every(row => row.title === 'Schedule' && row.link === '/exam'))
    return data.map((row, index) => ({ ...row, id: String(index), isRead: false, createdAt: new Date() }))
  } } }, __esModule: true }
  stub.loaded = true
  require.cache[prismaId] = stub
  context.after(() => {
    if (original) require.cache[prismaId] = original
    else delete require.cache[prismaId]
    delete require.cache[repositoryId]
  })
  const { createForUsers } = await import('./notifications.repository')
  const userIds = Array.from({ length: 200 }, (_, index) => `user-${index}`)
  assert.equal((await createForUsers({ userIds: [...userIds, userIds[0]!, ''], title: 'Schedule', content: 'New', link: '/exam' })).length, 200)
  assert.equal(calls, 1)
  assert.deepEqual(await createForUsers({ userIds: [], title: 'Schedule', content: 'New' }), [])
  assert.equal(calls, 1)
  fail = true
  await assert.rejects(createForUsers({ userIds, title: 'Schedule', content: 'New', link: '/exam' }), /database rejected batch/)
})
