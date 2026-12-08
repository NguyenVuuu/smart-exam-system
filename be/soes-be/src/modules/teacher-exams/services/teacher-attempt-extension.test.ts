import assert from 'node:assert/strict'
import test from 'node:test'
import Module from 'node:module'

test('extension emits the committed deadline only after a successful authorized update', async context => {
  const paths = [
    '../repositories/teacher-exams.repository', '../repositories/teacher-exam-lifecycle.repository',
    '../mappers/teacher-exam.mapper', '../../notifications/notifications.service',
    '../../proctoring/proctoring-realtime.events', './exam-blockchain.service',
    '../repositories/exam-review-snapshot.repository', './teacher-exams.service',
  ].map(path => require.resolve(path))
  const originals = paths.map(path => require.cache[path])
  const stub = (index: number, exports: unknown) => {
    const module = new Module(paths[index]); module.exports = exports; module.loaded = true
    require.cache[paths[index]] = module
  }
  context.after(() => paths.forEach((path, index) => {
    if (originals[index]) require.cache[path] = originals[index]
    else delete require.cache[path]
  }))
  const events: Array<{ id: string; event: string; data: unknown }> = []
  const previous = new Date(Date.now() + 300_000)
  let conflict = false
  let committed = false
  stub(0, {
    findTeacherContext: async () => ({ departmentId: 'department', userId: 'teacher-user' }),
    findAttemptForExtension: async () => ({ id: 'attempt', examScheduleId: 'schedule', status: 'IN_PROGRESS',
      deadlineAt: previous, student: { user: { fullName: 'Fixture' } } }),
    updateAttemptDeadline: async (id: string, expected: Date, deadlineAt: Date) => {
      assert.equal(expected, previous)
      if (conflict) return null
      committed = true
      return { id, deadlineAt }
    },
  })
  for (const index of [1, 2, 3, 5, 6]) stub(index, {})
  stub(4, { emitAttemptEvent: (id: string, event: string, data: unknown) => {
    assert.equal(committed, true)
    events.push({ id, event, data })
  } })
  delete require.cache[paths[7]]
  const service = require('./teacher-exams.service') as typeof import('./teacher-exams.service')
  await service.extendAttemptTime('teacher', { attemptId: 'attempt', extraMinutes: 5, reason: 'Connection recovery' })
  assert.deepEqual(events, [{ id: 'attempt', event: 'proctoring:time-extended', data: {
    attemptId: 'attempt', scheduleId: 'schedule', extraMinutes: 5,
    newDeadline: new Date(previous.getTime() + 300_000).toISOString(),
  } }])
  conflict = true
  await assert.rejects(service.extendAttemptTime('teacher', { attemptId: 'attempt', extraMinutes: 5, reason: 'Retry' }), /changed/)
  assert.equal(events.length, 1)
})
