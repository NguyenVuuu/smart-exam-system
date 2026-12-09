import { test } from 'node:test'
import assert from 'node:assert/strict'
import Module from 'node:module'
import express from 'express'

test('heartbeat IP comes from the trusted request context, never the student body', async context => {
  const serviceId = require.resolve('../services/student-take-exam.service')
  const controllerId = require.resolve('./student-take-exam.controller')
  const original = require.cache[serviceId]
  const ips: unknown[] = []
  const stub = new Module(serviceId)
  stub.exports = { sendHeartbeat: async (...args: unknown[]) => { ips.push(args[4]); return { remainingSeconds: 60, isOnline: true } } }
  require.cache[serviceId] = stub
  delete require.cache[controllerId]
  context.after(() => { if (original) require.cache[serviceId] = original; else delete require.cache[serviceId]; delete require.cache[controllerId] })
  const { sendHeartbeat } = await import('./student-take-exam.controller')
  const app = express()
  app.set('trust proxy', 1)
  app.use(express.json())
  app.post('/:scheduleId/:attemptId', (req, _res, next) => {
    req.user = { id: 'user', role: 'STUDENT', profileId: 'student' } as typeof req.user
    next()
  }, sendHeartbeat)
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>(resolve => server.once('listening', resolve))
  context.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  const address = server.address() as { port: number }
  const response = await fetch(`http://127.0.0.1:${address.port}/schedule/11111111-1111-4111-8111-111111111111`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.1, 192.0.2.10' },
    body: JSON.stringify({ ipAddress: '10.0.0.1' }),
  })
  assert.equal(response.status, 200)
  assert.deepEqual(ips, ['192.0.2.10'])
})
