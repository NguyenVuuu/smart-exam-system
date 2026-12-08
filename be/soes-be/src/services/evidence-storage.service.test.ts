import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { getS3Client, sha256 } from '../lib/s3'
import { uploadViolationEvidenceFiles } from './evidence-storage.service'

test('new evidence needs one conditional write; retries verify the same bytes without overwriting evidence', async context => {
  process.env.AWS_S3_EVIDENCE_BUCKET = 'fixture-evidence'
  const bytes = Buffer.from('fixture image')
  const file: Express.Multer.File = { fieldname: 'evidence', originalname: 'camera.jpg', encoding: '7bit', mimetype: 'image/jpeg',
    size: bytes.length, buffer: bytes, stream: Readable.from(bytes), destination: '', filename: '', path: '' }
  let writes = 0
  let checks = 0
  let conflicting = false
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    if (command instanceof PutObjectCommand) {
      writes++
      assert.equal(command.input.IfNoneMatch, '*')
      if (writes > 1) throw Object.assign(new Error('exists'), { name: 'PreconditionFailed' })
      return {}
    }
    assert(command instanceof HeadObjectCommand)
    checks++
    return { Metadata: { sha256: conflicting ? 'other bytes' : sha256(bytes) } }
  })
  const input = { attemptId: 'attempt', violationType: 'PHONE_DETECTED', detectedAt: new Date(), files: [file],
    storagePrefix: 'exam-schedules/schedule', violationId: 'violation' }
  const first = await uploadViolationEvidenceFiles(input)
  assert.equal(checks, 0)
  assert.deepEqual(await uploadViolationEvidenceFiles(input), first)
  assert.equal(checks, 1)
  conflicting = true
  await assert.rejects(uploadViolationEvidenceFiles(input), /different content/)
})
