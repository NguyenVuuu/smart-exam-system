import { randomUUID } from 'node:crypto'
import { extname } from 'node:path'
import { s3Config } from '../config/storage'
import { getS3Object, headS3Object, putS3Object, sha256, signedS3Url } from '../lib/s3'
import { ConflictError } from '../errors/AppError'

const safe = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '-')

export async function uploadViolationEvidenceFiles(input: {
  attemptId: string; violationType: string; detectedAt: Date; files: Express.Multer.File[]
  storagePrefix?: string | null; violationId?: string
}) {
  const names: string[] = []
  for (const [index, file] of input.files.entries()) {
    const kind = /SCREEN|TAB_SWITCH|FULLSCREEN/.test(input.violationType) ? 'screen' : 'webcam'
    const prefix = input.storagePrefix?.replace(/^\/+|\/+$/g, '') || 'exam-schedules/unassigned'
    const id = input.violationId || randomUUID()
    const key = `${prefix}/attempts/${safe(input.attemptId)}/violations/${safe(id)}/${kind}/${index}${extname(file.originalname).toLowerCase() || '.jpg'}`
    try {
      await putS3Object(s3Config.evidenceBucket, key, file.buffer, file.mimetype, file.originalname)
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'PreconditionFailed') throw error
      const existing = await headS3Object(s3Config.evidenceBucket, key)
      if (existing?.Metadata?.sha256 !== sha256(file.buffer)) throw new ConflictError('Evidence object already exists with different content')
    }
    names.push(key)
  }
  return names
}

export const getViolationEvidenceUrl = (objectName: string) => signedS3Url(s3Config.evidenceBucket, objectName)
export async function getViolationEvidenceObject(objectName: string) {
  return (await getS3Object(s3Config.evidenceBucket, objectName)).stream
}

export function getLocalViolationEvidenceUrl(objectName: string) {
  return `/api/local-evidence/${objectName.split('/').map(encodeURIComponent).join('/')}`
}
