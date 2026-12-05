import assert from 'node:assert/strict'
import Module from 'node:module'
import { test } from 'node:test'

test('schedule creation retains full chain verification and batches all student notifications', async context => {
  const paths = ['../repositories/teacher-exam-schedule.repository', '../../exam-schedules/repositories/exam-schedule.repository',
    '../../../utils/transaction', '../../exam-schedules/mappers/exam-schedule.mapper', '../../notifications/notifications.service', './exam-blockchain.service']
  const ids = paths.map(path => require.resolve(path))
  const originals = ids.map(id => require.cache[id])
  const serviceId = require.resolve('./teacher-exam-schedule.service')
  const events: string[] = []
  let valid = true
  const stubs = [{
    findOwnedExam: async () => ({ id: 'exam', type: 'MIDTERM', status: 'READY', subjectId: 'subject', semesterId: 'semester',
      title: 'Exam', contentHash: 'hash', defaultDurationMinutes: 45, _count: { examQuestions: 10 } }),
    findOwnedCourse: async () => ({ id: 'course', code: 'CLASS-1', subjectId: 'subject', semesterId: 'semester' }),
    listCourseStudentNotificationTargets: async () => Array.from({ length: 200 }, (_, index) => ({ userId: `user-${index}`, courseOfferingId: 'course' })),
  }, {
    findScheduleConflicts: async () => { events.push('conflicts'); return [null, null] },
    createSchedule: async (_tx: unknown, input: { durationMinutes: number }) => {
      assert.equal(input.durationMinutes, 45); events.push('create'); return { id: 'schedule', title: 'Schedule' }
    },
  }, { runSerializable: async (work: (tx: object) => Promise<unknown>) => work({}) },
  { toExamScheduleDto: (row: unknown) => row }, {
    notifyUsers: async (users: string[], _title: string, _content: string, options: { link: string }) => {
      assert.equal(users.length, 200)
      assert.equal(options.link, '/student/course-offerings/course/exam-schedules/schedule')
      events.push('notify-batch')
    },
  }, {
    requireVerifiedExamAnchor: async () => {
      events.push('verify-chain')
      if (!valid) throw new Error('Unverified blockchain anchor')
    },
  }]
  ids.forEach((id, index) => { const stub = new Module(id); stub.exports = stubs[index]; stub.loaded = true; require.cache[id] = stub })
  context.after(() => {
    ids.forEach((id, index) => { if (originals[index]) require.cache[id] = originals[index]; else delete require.cache[id] })
    delete require.cache[serviceId]
  })
  const service = await import('./teacher-exam-schedule.service')
  const input = { courseOfferingId: 'course', startTime: new Date(), endTime: new Date(), durationMinutes: 999 } as Parameters<typeof service.create>[3]
  await service.create('teacher', 'user', 'exam', input)
  assert.deepEqual(events, ['verify-chain', 'conflicts', 'create', 'notify-batch'])
  events.length = 0
  valid = false
  await assert.rejects(service.create('teacher', 'user', 'exam', input), /Unverified blockchain anchor/)
  assert.deepEqual(events, ['verify-chain'])
})
