import 'dotenv/config'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import prisma from '../src/lib/prisma'
import { s3Config, storageBuckets } from '../src/config/storage'
import { downloadS3Buffer, headS3Object, putS3Object, sha256 } from '../src/lib/s3'
import { fileObjectKey } from '../src/services/storage.service'
import { inventorySources, readSource, type SourceFile } from './storage-migration-sources'

const apply = process.argv.includes('--apply')
const output = path.resolve('../../outputs/s3-migration')
const verified = new Set<string>()
const completedChecksums = new Set<string>()

function destination(file: SourceFile) {
  return file.targetCategory === 'evidence'
    ? { bucket: s3Config.evidenceBucket, key: file.key }
    : { bucket: s3Config.filesBucket, key: fileObjectKey(file.targetCategory, file.key) }
}

async function copyVerified(file: SourceFile) {
  const target = destination(file)
  const bytes = await readSource(file)
  const checksum = sha256(bytes)
  const existing = await headS3Object(target.bucket, target.key)
  if (existing && (existing.Metadata?.sha256 !== checksum || existing.ContentLength !== bytes.length)) {
    throw new Error('Destination conflict; refusing to overwrite S3 object')
  }
  if (existing && completedChecksums.has(`${target.bucket}:${target.key}:${checksum}`)) {
    verified.add(`${file.targetCategory}:${file.key}`)
    return
  }
  if (!existing) await putS3Object(target.bucket, target.key, bytes, file.contentType, path.basename(file.key))
  const copied = await downloadS3Buffer(target.bucket, target.key)
  if (sha256(copied) !== checksum) throw new Error('S3 checksum verification failed')
  verified.add(`${file.targetCategory}:${file.key}`)
  await appendFile(path.join(output, 'verified.jsonl'), JSON.stringify({ ...file, target, size: bytes.length, checksum }) + '\n')
}

async function updateMetadata() {
  const materials = await prisma.material.findMany({ where: { storageProvider: 'SUPABASE' }, select: { id: true, storagePath: true } })
  const evidence = await prisma.violationEvidence.findMany({ where: { storageProvider: { in: ['MINIO', 'LOCAL'] } },
    select: { id: true, objectName: true, storageProvider: true, bucket: true } })
  const attachments = await prisma.postAttachment.findMany({ select: { id: true, storagePath: true } })
  const localMaterials = await prisma.material.findMany({ where: { storageProvider: 'LOCAL' }, select: { id: true, storagePath: true } })
  const missingMaterials = materials.filter(row => !verified.has(`${storageBuckets.courseMaterials}:${row.storagePath}`))
  const missingAttachments = attachments.filter(row => !verified.has(`${storageBuckets.courseMaterials}:${row.storagePath}`))
  const missingEvidence = evidence.filter(row => !verified.has(`evidence:${row.objectName}`))
  await writeFile(path.join(output, 'missing-references.json'), JSON.stringify({ materials: missingMaterials, localMaterials, attachments: missingAttachments, evidence: missingEvidence }, null, 2))
  await writeFile(path.join(output, 'metadata-before.json'), JSON.stringify({ materials, evidence }, null, 2), { flag: 'wx' })
    .catch((error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST') return
      throw error
    })
  for (const row of materials) {
    if (verified.has(`${storageBuckets.courseMaterials}:${row.storagePath}`)) await prisma.material.updateMany({
      where: { id: row.id, storageProvider: 'SUPABASE', storagePath: row.storagePath }, data: { storageProvider: 'S3' },
    })
  }
  for (const row of evidence) {
    if (verified.has(`evidence:${row.objectName}`)) await prisma.violationEvidence.updateMany({
      where: { id: row.id, objectName: row.objectName, storageProvider: row.storageProvider },
      data: { storageProvider: 'S3', bucket: s3Config.evidenceBucket },
    })
  }
  console.log(JSON.stringify({ missingMaterials: missingMaterials.length, missingLocalMaterials: localMaterials.length,
    missingAttachments: missingAttachments.length, missingEvidence: missingEvidence.length }))
  if (missingMaterials.length || missingEvidence.length || localMaterials.length || missingAttachments.length) process.exitCode = 2
}

async function main() {
  await mkdir(output, { recursive: true })
  const previous = await readFile(path.join(output, 'verified.jsonl'), 'utf8').catch((error: unknown) => {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return ''
    throw error
  })
  for (const line of previous.split('\n').filter(Boolean)) {
    const record: { target: { bucket: string; key: string }; checksum: string } = JSON.parse(line)
    completedChecksums.add(`${record.target.bucket}:${record.target.key}:${record.checksum}`)
  }
  const files = await inventorySources()
  await writeFile(path.join(output, 'inventory.json'), JSON.stringify(files, null, 2))
  console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', objects: files.length,
    sources: Object.fromEntries(['SUPABASE', 'MINIO', 'LOCAL'].map(provider => [provider, files.filter(file => file.provider === provider).length])) }))
  if (!apply) return
  for (let index = 0; index < files.length; index += 2) {
    await Promise.all(files.slice(index, index + 2).map(copyVerified))
    if (index % 20 === 0 || index + 2 >= files.length) {
      console.log(JSON.stringify({ verified: Math.min(index + 2, files.length), total: files.length }))
    }
  }
  await updateMetadata()
}

main().catch(error => { console.error('S3 migration failed:', error instanceof Error ? error.message : 'Unknown error'); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
