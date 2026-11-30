import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DeleteObjectsCommand, ListObjectVersionsCommand } from '@aws-sdk/client-s3'
import { deleteS3Objects, getS3Client } from './s3'

test('permanent deletion lists all pages and removes exact-key versions and delete markers only', async context => {
  let pages = 0
  const deleted: Array<{ Key?: string; VersionId?: string }> = []
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    if (command instanceof ListObjectVersionsCommand) {
      pages++
      assert.equal(command.input.Prefix, 'file.pdf')
      if (pages === 1) return { Versions: [{ Key: 'file.pdf', VersionId: 'new' }, { Key: 'file.pdf-copy', VersionId: 'unrelated' }],
        DeleteMarkers: [{ Key: 'file.pdf', VersionId: 'marker' }], IsTruncated: true, NextKeyMarker: 'file.pdf', NextVersionIdMarker: 'marker' }
      assert.equal(command.input.KeyMarker, 'file.pdf')
      assert.equal(command.input.VersionIdMarker, 'marker')
      return { Versions: [{ Key: 'file.pdf', VersionId: 'null' }], IsTruncated: false }
    }
    assert(command instanceof DeleteObjectsCommand)
    deleted.push(...command.input.Delete!.Objects!)
    return {}
  })
  await deleteS3Objects('bucket', ['file.pdf', 'file.pdf'])
  assert.equal(pages, 2)
  assert.deepEqual(deleted, [{ Key: 'file.pdf', VersionId: 'new' }, { Key: 'file.pdf', VersionId: 'marker' }, { Key: 'file.pdf', VersionId: 'null' }])
})

test('deleting an already absent exact key is idempotent and does not delete neighboring keys', async context => {
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    assert(command instanceof ListObjectVersionsCommand)
    return { Versions: [{ Key: 'file.pdf-copy', VersionId: 'other' }] }
  })
  await deleteS3Objects('bucket', ['file.pdf'])
})

test('missing version permission fails the delete instead of reporting a successful deletion', async context => {
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    assert(command instanceof ListObjectVersionsCommand)
    throw Object.assign(new Error('AccessDenied'), { name: 'AccessDenied' })
  })
  await assert.rejects(deleteS3Objects('bucket', ['file.pdf']), /AccessDenied/)
})

test('partial version deletion errors propagate and files are processed at most four at a time', async context => {
  let active = 0
  let maximum = 0
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    if (command instanceof ListObjectVersionsCommand) {
      maximum = Math.max(maximum, ++active)
      await new Promise(resolve => setImmediate(resolve))
      active--
      return { Versions: [{ Key: command.input.Prefix, VersionId: 'v1' }] }
    }
    assert(command instanceof DeleteObjectsCommand)
    return { Errors: [{ Key: command.input.Delete!.Objects![0].Key, Code: 'AccessDenied' }] }
  })
  await assert.rejects(deleteS3Objects('bucket', Array.from({ length: 8 }, (_, index) => `file-${index}`)), /could not delete/)
  assert.equal(maximum, 4)
})
