import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import express from 'express'
import { GetObjectCommand } from '@aws-sdk/client-s3'
import routes from './storage.routes'
import { errorHandler } from '../../middlewares/errorHandler'
import { getS3Client } from '../../lib/s3'

test('asset routes stream presentation images but never expose documents or evidence', async context => {
  const bytes = Buffer.from('fixture png')
  let reads = 0
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    assert(command instanceof GetObjectCommand)
    reads++
    return { Body: Readable.from(bytes), ContentType: 'image/png', ContentLength: bytes.length }
  })
  const app = express()
  app.use('/api/storage', routes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await new Promise<void>(resolve => server.once('listening', resolve))
  context.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())))
  const address = server.address()
  assert(address && typeof address !== 'string')
  const root = `http://127.0.0.1:${address.port}/api/storage`
  const image = await fetch(`${root}/assets/question-images/teachers/id/image.png`)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes)
  for (const category of ['course-materials', 'ai-source-files', 'post-attachments', 'evidence']) {
    assert.equal((await fetch(`${root}/assets/${category}/private-file`)).status, 404)
  }
  assert.equal(reads, 1)
})
