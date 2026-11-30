import { randomUUID } from 'node:crypto'
import { ValidationError } from '../errors/AppError'
import { storageBuckets, s3Config } from '../config/storage'
import { deleteS3Objects, downloadS3Buffer, listS3Objects, putS3Object, sha256 } from '../lib/s3'

export interface StoredUpload {
  originalName: string
  objectName: string
  storagePath: string
  fileSize: number
  contentType: string
  checksum: string
  publicUrl?: string
}

const safeName = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'file'

export const checksumBuffer = sha256

export function originalFileName(name: string) {
  if (/[^\u0000-\u00ff]/.test(name)) return name
  const decoded = Buffer.from(name, 'latin1').toString('utf8')
  return decoded.includes('\ufffd') ? name : decoded
}

export function fileObjectKey(bucket: string, storagePath: string) {
  if (!Object.values<string>(storageBuckets).includes(bucket)) throw new ValidationError('Invalid file category')
  if (storagePath.split('/').some(part => part === '..' || part === '.') || storagePath.startsWith('/')) {
    throw new ValidationError('Invalid storage path')
  }
  const category = bucket === storageBuckets.courseMaterials && storagePath.includes('/post-attachments/')
    ? 'post-attachments' : bucket
  return `${category}/${storagePath}`
}

export function publicAssetUrl(bucket: string, storagePath: string) {
  if (bucket !== storageBuckets.questionImages && bucket !== storageBuckets.systemAssets) {
    throw new ValidationError('Only presentation images may have a public application URL')
  }
  return `${s3Config.publicApiUrl}/api/storage/assets/${fileObjectKey(bucket, storagePath).split('/').map(encodeURIComponent).join('/')}`
}

export async function uploadBufferToBucket(bucket: string, file: Express.Multer.File, prefix: string,
  options: { publicUrl?: boolean; objectName?: string; upsert?: boolean } = {}): Promise<StoredUpload> {
  if (!file.buffer?.length) throw new ValidationError('Uploaded file is empty')
  const originalName = originalFileName(file.originalname || 'file')
  const objectName = options.objectName ?? `${prefix}/${randomUUID()}-${safeName(originalName)}`
  const publicUrl = options.publicUrl ? publicAssetUrl(bucket, objectName) : undefined
  await putS3Object(s3Config.filesBucket, fileObjectKey(bucket, objectName), file.buffer,
    file.mimetype || 'application/octet-stream', originalName, options.upsert)
  return { originalName, objectName, storagePath: objectName, fileSize: file.buffer.length,
    contentType: file.mimetype || 'application/octet-stream', checksum: sha256(file.buffer), publicUrl }
}

export const downloadBufferFromBucket = (bucket: string, storagePath: string) =>
  downloadS3Buffer(s3Config.filesBucket, fileObjectKey(bucket, storagePath))

export async function listObjectNamesInPrefix(bucket: string, prefix: string): Promise<Set<string>> {
  const root = `${fileObjectKey(bucket, prefix).replace(/\/+$/, '')}/`
  const names = new Set<string>()
  for await (const object of listS3Objects(s3Config.filesBucket, root)) {
    const name = object.Key!.slice(root.length)
    if (name && !name.includes('/')) names.add(name)
  }
  return names
}

export const removeObjectsFromBucket = (bucket: string, paths: string[]) =>
  deleteS3Objects(s3Config.filesBucket, paths.filter(Boolean).map(path => fileObjectKey(bucket, path)))
