import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { clientRequestContext } from './auditRequestContext'

test('only trusts configured proxy hops, ignoring forged leftmost forwarded addresses', async context => {
  const app = express()
  app.set('trust proxy', 1)
  app.get('/', (req, res) => res.json(clientRequestContext(req)))
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>(resolve => server.once('listening', resolve))
  context.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address() as { port: number }
  const url = `http://127.0.0.1:${address.port}`
  const proxied = await fetch(url, { headers: { 'X-Forwarded-For': '1.2.3.4, ::ffff:192.0.2.10' } })
  assert.equal((await proxied.json() as { ipAddress: string }).ipAddress, '192.0.2.10')
  app.set('trust proxy', false)
  const direct = await fetch(url, { headers: { 'X-Forwarded-For': '1.2.3.4' } })
  assert.equal((await direct.json() as { ipAddress: string }).ipAddress, '127.0.0.1')
})
