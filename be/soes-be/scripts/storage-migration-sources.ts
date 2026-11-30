import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { Client, type BucketItem } from 'minio'
import { requireSupabase, minioConfig } from './legacy-storage.config'
import { storageBuckets } from '../src/config/storage'

export interface SourceFile {
  provider: 'SUPABASE' | 'MINIO' | 'LOCAL'
  sourceBucket: string
  key: string
  targetCategory: string
  contentType: string
}

const minio = new Client({ endPoint: minioConfig.endPoint, port: minioConfig.port, useSSL: minioConfig.useSSL,
  accessKey: minioConfig.accessKey, secretKey: minioConfig.secretKey })

const legacyBuckets = () => ({
  [storageBuckets.courseMaterials]: process.env.SUPABASE_COURSE_MATERIAL_BUCKET || 'course-materials',
  [storageBuckets.aiSourceFiles]: process.env.SUPABASE_AI_SOURCE_BUCKET || 'ai-source-files',
  [storageBuckets.questionImages]: process.env.SUPABASE_QUESTION_IMAGE_BUCKET || 'question-images',
  [storageBuckets.systemAssets]: process.env.SUPABASE_SYSTEM_ASSET_BUCKET || process.env.SUPABASE_QUESTION_IMAGE_BUCKET || 'question-images',
})

export async function inventorySources(): Promise<SourceFile[]> {
  const files: SourceFile[] = []
  for (const bucket of new Set(Object.values(legacyBuckets()))) {
    const folders = ['']
    while (folders.length) {
      const prefix = folders.pop()!
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await requireSupabase().storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } })
        if (error || !data) throw new Error(`Cannot inventory Supabase category: ${bucket}`)
        for (const object of data) {
          const key = prefix ? `${prefix}/${object.name}` : object.name
          if (!object.id) { folders.push(key); continue }
          const targetCategory = bucket === legacyBuckets()[storageBuckets.systemAssets] && key.startsWith('branding/')
            ? storageBuckets.systemAssets : Object.entries(legacyBuckets()).find(([, name]) => name === bucket)![0]
          files.push({ provider: 'SUPABASE', sourceBucket: bucket, key, targetCategory,
            contentType: String(object.metadata?.mimetype || 'application/octet-stream') })
        }
        if (data.length < 1000) break
      }
    }
  }
  if (await minio.bucketExists(minioConfig.evidenceBucket)) {
    for await (const item of minio.listObjectsV2(minioConfig.evidenceBucket, '', true)) {
      const object = item as BucketItem
      if (object.name) files.push({ provider: 'MINIO', sourceBucket: minioConfig.evidenceBucket,
        key: object.name, targetCategory: 'evidence', contentType: imageMime(object.name) })
    }
  }
  await inventoryLocal(path.resolve('uploads/evidence'), '', files)
  return files
}

async function inventoryLocal(root: string, prefix: string, files: SourceFile[]) {
  const entries = await readdir(path.join(root, prefix), { withFileTypes: true }).catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return []
    throw error
  })
  for (const entry of entries) {
    const key = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) await inventoryLocal(root, key, files)
    else if (entry.isFile()) files.push({ provider: 'LOCAL', sourceBucket: '', key, targetCategory: 'evidence', contentType: imageMime(key) })
  }
}

function imageMime(key: string) {
  return /\.png$/i.test(key) ? 'image/png' : /\.webp$/i.test(key) ? 'image/webp' : 'image/jpeg'
}

export async function readSource(file: SourceFile): Promise<Buffer> {
  if (file.provider === 'LOCAL') return readFile(path.resolve('uploads/evidence', file.key))
  if (file.provider === 'SUPABASE') {
    const { data, error } = await requireSupabase().storage.from(file.sourceBucket).download(file.key)
    if (error || !data) throw new Error('Cannot read Supabase source object')
    return Buffer.from(await data.arrayBuffer())
  }
  const chunks: Buffer[] = []
  for await (const chunk of await minio.getObject(file.sourceBucket, file.key)) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}
