import assert from 'node:assert/strict'
import test from 'node:test'
import Module from 'node:module'
import express from 'express'
import jwt from 'jsonwebtoken'
import { errorHandler } from '../../../middlewares/errorHandler'

test('HTTP authentication returns 401 for invalid access tokens and preserves real server failures', async context => {
  const secret = 'fixture-only-access-secret-for-http-auth-tests'
  const originalSecret = process.env.JWT_ACCESS_SECRET
  process.env.JWT_ACCESS_SECRET = secret
  const redisId = require.resolve('../../../lib/redis')
  const middlewareId = require.resolve('./authenticate')
  const originalRedis = require.cache[redisId]
  const originalMiddleware = require.cache[middlewareId]
  const stub = new Module(redisId)
  stub.loaded = true
  stub.exports = { tokenBlacklist: { isBlacklisted: async (id: string) => {
    if (id === 'redis-failure') throw new Error('Fixture Redis unavailable')
    return id === 'revoked'
  } } }
  require.cache[redisId] = stub
  delete require.cache[middlewareId]
  context.after(() => {
    if (originalSecret === undefined) delete process.env.JWT_ACCESS_SECRET
    else process.env.JWT_ACCESS_SECRET = originalSecret
    if (originalRedis) require.cache[redisId] = originalRedis
    else delete require.cache[redisId]
    if (originalMiddleware) require.cache[middlewareId] = originalMiddleware
    else delete require.cache[middlewareId]
  })
  const { authenticate } = require('./authenticate') as typeof import('./authenticate')
  const app = express()
  let protectedWrites = 0
  app.post('/protected-write', authenticate, (_req, res) => { protectedWrites++; res.json({ success: true }) })
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>(resolve => server.once('listening', resolve))
  context.after(() => new Promise<void>(resolve => server.close(() => resolve())))
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const send = (token: string) => fetch(`http://127.0.0.1:${address.port}/protected-write`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
  })
  const payload = { sub: 'user', role: 'TEACHER', profileId: 'teacher' }
  for (const [name, token] of [
    ['expired', jwt.sign(payload, secret, { expiresIn: -1 })],
    ['wrong signature', jwt.sign(payload, 'other-fixture-secret')],
    ['malformed', 'not-a-jwt'],
    ['not active yet', jwt.sign(payload, secret, { notBefore: 60 })],
    ['revoked', jwt.sign(payload, secret, { jwtid: 'revoked' })],
  ]) {
    const response = await send(token)
    assert.equal(response.status, 401, name)
    assert.equal((await response.json() as { success: boolean }).success, false)
  }
  assert.equal(protectedWrites, 0, 'Unauthorized requests must not execute the schedule creation handler')
  assert.equal((await send(jwt.sign(payload, secret))).status, 200)
  assert.equal(protectedWrites, 1)
  assert.equal((await send(jwt.sign(payload, secret, { jwtid: 'redis-failure' }))).status, 500)
  delete process.env.JWT_ACCESS_SECRET
  assert.equal((await send(jwt.sign(payload, secret))).status, 500)
  assert.equal(protectedWrites, 1)
})
