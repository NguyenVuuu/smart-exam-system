import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import { Agent } from 'node:https'
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectsCommand, ListObjectsV2Command, ListObjectVersionsCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { s3Config } from '../config/storage'
import { AppError, NotFoundError } from '../errors/AppError'

let client: S3Client | undefined
export function getS3Client() {
  return client ??= new S3Client({ region: s3Config.region, maxAttempts: 3,
    requestHandler: { connectionTimeout: 5000, requestTimeout: 30000,
      httpsAgent: new Agent({ keepAlive: true, maxSockets: 16 }) } })
}

export function sha256(bytes: Buffer) { return createHash('sha256').update(bytes).digest('hex') }

export async function putS3Object(bucket: string, key: string, bytes: Buffer, contentType: string, fileName: string, overwrite = false) {
  if (!bucket) throw new AppError(503, 'S3 storage is not configured')
  await getS3Client().send(new PutObjectCommand({
    Bucket: bucket, Key: key, Body: bytes, ContentType: contentType,
    ContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    ChecksumSHA256: createHash('sha256').update(bytes).digest('base64'),
    Metadata: { sha256: sha256(bytes), 'original-name': encodeURIComponent(fileName) },
    ...(!overwrite && { IfNoneMatch: '*' }),
  }))
}

export async function getS3Object(bucket: string, key: string) {
  const result = await getS3Client().send(new GetObjectCommand({ Bucket: bucket, Key: key })).catch((error: unknown) => {
    if (error instanceof Error && error.name === 'NoSuchKey') throw new NotFoundError('Stored file not found')
    throw error
  })
  if (!(result.Body instanceof Readable)) throw new AppError(503, 'S3 returned an unreadable object')
  return { stream: result.Body, contentType: result.ContentType || 'application/octet-stream', size: result.ContentLength }
}

export async function downloadS3Buffer(bucket: string, key: string) {
  const { stream } = await getS3Object(bucket, key)
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  return Buffer.concat(chunks)
}

export async function headS3Object(bucket: string, key: string) {
  try { return await getS3Client().send(new HeadObjectCommand({ Bucket: bucket, Key: key })) }
  catch (error) {
    if (error instanceof Error && error.name === 'NotFound') return null
    throw error
  }
}

export async function deleteS3Objects(bucket: string, keys: string[]) {
  const unique = [...new Set(keys.filter(Boolean))]
  for (let start = 0; start < unique.length; start += 4) {
    await Promise.all(unique.slice(start, start + 4).map(key => deleteExactKey(bucket, key)))
  }
}

async function deleteExactKey(bucket: string, key: string) {
  const versions: Array<{ Key: string; VersionId: string }> = []
  let keyMarker: string | undefined
  let versionMarker: string | undefined
  do {
    const page = await getS3Client().send(new ListObjectVersionsCommand({
      Bucket: bucket, Prefix: key, KeyMarker: keyMarker, VersionIdMarker: versionMarker,
    }))
    for (const item of [...page.Versions ?? [], ...page.DeleteMarkers ?? []]) {
      if (item.Key === key && item.VersionId) versions.push({ Key: key, VersionId: item.VersionId })
    }
    keyMarker = page.IsTruncated ? page.NextKeyMarker : undefined
    versionMarker = page.IsTruncated ? page.NextVersionIdMarker : undefined
    if (page.IsTruncated && !keyMarker) throw new AppError(503, 'Incomplete S3 version listing')
  } while (keyMarker)
  for (let start = 0; start < versions.length; start += 1000) {
    const result = await getS3Client().send(new DeleteObjectsCommand({ Bucket: bucket,
      Delete: { Objects: versions.slice(start, start + 1000), Quiet: true } }))
    if (result.Errors?.length) throw new AppError(503, 'S3 could not delete all versions of the requested file')
  }
}

export async function* listS3Objects(bucket: string, prefix: string) {
  let continuationToken: string | undefined
  do {
    const page = await getS3Client().send(new ListObjectsV2Command({
      Bucket: bucket, Prefix: prefix, ContinuationToken: continuationToken,
    }))
    for (const object of page.Contents ?? []) if (object.Key) yield object
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined
    if (page.IsTruncated && !continuationToken) throw new AppError(503, 'Incomplete S3 listing')
  } while (continuationToken)
}

export function signedS3Url(bucket: string, key: string) {
  return getSignedUrl(getS3Client(), new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: s3Config.urlExpirySeconds })
}
