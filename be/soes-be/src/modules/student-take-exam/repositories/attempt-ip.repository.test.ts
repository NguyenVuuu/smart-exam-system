import { test } from 'node:test'
import assert from 'node:assert/strict'
import Module from 'node:module'

test('IP observations serialize concurrent transitions, deduplicate shared peers and skip inactive attempts', async context => {
  const prismaId = require.resolve('../../../lib/prisma')
  const repoId = require.resolve('./attempt-ip.repository')
  const original = require.cache[prismaId]
  const now = new Date()
  type Row = { id: string; studentId: string; status: string; deadlineAt: Date;
    student: { studentCode: string; user: { fullName: string } };
    examSchedule: { locationMode: string; allowedIpRanges: string[] };
    examSession: { ipAddress: string; lastHeartbeat: Date } }
  const rows = new Map<string, Row>(['a', 'b', 'stale', 'submitted'].map(id => [id, {
    id, studentId: id, status: id === 'submitted' ? 'SUBMITTED' : 'IN_PROGRESS',
    deadlineAt: new Date(now.getTime() + 60_000), student: { studentCode: id, user: { fullName: id } },
    examSchedule: { locationMode: 'ONLINE', allowedIpRanges: [] },
    examSession: { ipAddress: '192.0.2.1', lastHeartbeat: new Date(now.getTime() - (id === 'stale' ? 3600_000 : 0)) },
  }]))
  const violations: Array<Record<string, any>> = []
  let lockCalls = 0
  const tx = {
    $queryRaw: async (sql: TemplateStringsArray) => { assert.match(sql.join(''), /pg_advisory_xact_lock/); lockCalls++ },
    examAttempt: {
      findFirst: async ({ where }: any) => {
        const row = rows.get(where.id)
        return row && row.status === where.status && row.deadlineAt > where.deadlineAt.gt ? row : null
      },
      findMany: async ({ where }: any) => [...rows.values()].filter(row => row.status === where.status &&
        row.deadlineAt > where.deadlineAt.gt && row.examSession.ipAddress === where.examSession.ipAddress &&
        row.examSession.lastHeartbeat >= where.examSession.lastHeartbeat.gte),
    },
    examSession: { upsert: async ({ where, update }: any) => Object.assign(rows.get(where.attemptId)!.examSession, update) },
    violation: {
      findMany: async ({ where }: any) => violations.filter(row => where.attemptId.in.includes(row.attemptId) &&
        row.violationType === where.violationType && row.metadata.ipAddress === where.metadata.equals),
      create: async ({ data }: any) => { const row = { id: String(violations.length), ...data }; violations.push(row); return row },
    },
  }
  let queue = Promise.resolve<unknown>(undefined)
  const stub = new Module(prismaId)
  stub.exports = { __esModule: true, default: { $transaction: (run: (client: typeof tx) => unknown) => {
    const result = queue.then(() => run(tx)); queue = result.catch(() => undefined); return result
  } } }
  require.cache[prismaId] = stub
  delete require.cache[repoId]
  context.after(() => { if (original) require.cache[prismaId] = original; else delete require.cache[prismaId]; delete require.cache[repoId] })
  const { observeAttemptIp } = await import('./attempt-ip.repository')
  const shared = await Promise.all([1, 2].map(() => observeAttemptIp('a', 'schedule', '192.0.2.1', now)))
  assert.equal(shared.flat().length, 2)
  assert.deepEqual(violations.map(row => row.attemptId), ['a', 'b'])
  assert.equal(violations[0]!.metadata.studentCount, 2)
  assert.equal(violations[0]!.metadata.warningOnly, true)
  const changed = await Promise.all([1, 2].map(() => observeAttemptIp('a', 'schedule', '192.0.2.2', now)))
  assert.equal(changed.flat().length, 1)
  assert.deepEqual(violations[violations.length - 1]!.metadata, { oldIp: '192.0.2.1', newIp: '192.0.2.2', warningOnly: true })
  assert.equal(rows.get('a')!.examSession.ipAddress, '192.0.2.2')
  rows.get('a')!.examSchedule = { locationMode: 'CAMPUS', allowedIpRanges: ['192.0.2.0/24'] }
  const campus = await observeAttemptIp('a', 'schedule', '192.0.3.1', now)
  assert.equal(campus[0]!.violation.severity, 'HIGH')
  assert.equal(rows.get('a')!.status, 'IN_PROGRESS', 'Warnings never end the exam')
  assert.deepEqual(await observeAttemptIp('submitted', 'schedule', '192.0.2.3', now), [])
  assert.equal(violations.length, 4)
  assert.equal(lockCalls, 6)
})
