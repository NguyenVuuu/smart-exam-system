import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { DeleteObjectsCommand, GetObjectCommand, ListObjectsV2Command, ListObjectVersionsCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { storageBuckets } from '../config/storage'
import { deleteS3Objects, getS3Client, sha256 } from '../lib/s3'
import { downloadBufferFromBucket, fileObjectKey, listObjectNamesInPrefix, originalFileName, publicAssetUrl, uploadBufferToBucket } from './storage.service'

test('uploads retain the exact original Vietnamese filename and use a separate unique object key', async context => {
  process.env.AWS_S3_FILES_BUCKET = 'fixture-files'
  const name = 'Giáo trình Java - Chương 1.pdf'
  const bytes = Buffer.from('synthetic fixture')
  let puts = 0
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    assert(command instanceof PutObjectCommand)
    puts++
    assert.equal(command.input.Bucket, 'fixture-files')
    assert.equal(command.input.IfNoneMatch, '*')
    assert.equal(command.input.Metadata?.['original-name'], encodeURIComponent(name))
    assert.equal(command.input.Metadata?.sha256, sha256(bytes))
    assert.equal(command.input.ContentDisposition, `inline; filename*=UTF-8''${encodeURIComponent(name)}`)
    return {}
  })
  const file: Express.Multer.File = { fieldname: 'file', originalname: name, encoding: '7bit', mimetype: 'application/pdf',
    size: bytes.length, buffer: bytes, stream: Readable.from(bytes), destination: '', filename: '', path: '' }
  const first = await uploadBufferToBucket(storageBuckets.courseMaterials, file, 'course-offerings/fixture/materials')
  const second = await uploadBufferToBucket(storageBuckets.courseMaterials, file, 'course-offerings/fixture/materials')
  assert.equal(first.originalName, name)
  assert.notEqual(first.objectName, second.objectName)
  assert.equal(puts, 2)
  assert.equal(originalFileName(Buffer.from(name).toString('latin1')), name)
  assert.equal(originalFileName('café.pdf'), 'café.pdf')
})

test('files and attachments stay in separate prefixes; private documents cannot obtain a public asset URL', () => {
  assert.equal(fileObjectKey(storageBuckets.courseMaterials, 'course-offerings/id/post-attachments/a.txt'),
    'post-attachments/course-offerings/id/post-attachments/a.txt')
  assert.throws(() => publicAssetUrl(storageBuckets.courseMaterials, 'private.pdf'))
  assert.throws(() => fileObjectKey(storageBuckets.questionImages, '../private.pdf'))
})

test('file listing consumes every continuation page and returns immediate filenames only', async context => {
  let pages = 0
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    assert(command instanceof ListObjectsV2Command)
    pages++
    const root = command.input.Prefix!
    return pages === 1 ? { Contents: [{ Key: `${root}first.pdf` }], IsTruncated: true, NextContinuationToken: 'next' }
      : { Contents: [{ Key: `${root}second.pdf` }, { Key: `${root}folder/hidden.pdf` }], IsTruncated: false }
  })
  assert.deepEqual([...await listObjectNamesInPrefix(storageBuckets.aiSourceFiles, 'teachers/id')], ['first.pdf', 'second.pdf'])
  assert.equal(pages, 2)
})

test('downloads preserve bytes and delete batches reject partial failures', async context => {
  const bytes = Buffer.from('exact original bytes')
  context.mock.method(getS3Client(), 'send', async (command: unknown) => {
    if (command instanceof GetObjectCommand) return { Body: Readable.from(bytes), ContentType: 'application/pdf' }
    if (command instanceof ListObjectVersionsCommand) return { Versions: [{ Key: 'file', VersionId: 'v1' }] }
    assert(command instanceof DeleteObjectsCommand)
    return { Errors: [{ Key: 'file', Code: 'AccessDenied' }] }
  })
  assert.deepEqual(await downloadBufferFromBucket(storageBuckets.courseMaterials, 'sample.pdf'), bytes)
  await assert.rejects(deleteS3Objects('fixture', ['file']), /could not delete/)
})
