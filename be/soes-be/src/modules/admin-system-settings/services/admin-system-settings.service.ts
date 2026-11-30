import { ValidationError } from '../../../errors/AppError'
import { randomUUID } from 'node:crypto'
import prisma from '../../../lib/prisma'
import { appConfig, examConfig, judge0Config } from '../../../config'
import { logger } from '../../../lib/logger'
import { storageBuckets, s3Config } from '../../../config/storage'
import { UPLOAD_LIMITS_MB } from '../../../middlewares/fileUpload'
import { publicAssetUrl, removeObjectsFromBucket, uploadBufferToBucket } from '../../../services/storage.service'
import { AUTH_TOKEN_LIFETIMES } from '../../../utils/jwt'
import { EVIDENCE_UPLOAD_LIMITS } from '../../student-take-exam/middlewares/evidence-upload'
import { writeAuditLog } from '../../audit-logs/audit-log.writer'
import type {
  AdminSystemSettingsDto,
  AiSettingsDto,
  ExamDefaultsSettingsDto,
  GeneralSettingsDto,
  UpdateAiSettingsDto,
  UpdateExamDefaultsSettingsDto,
  UpdateGeneralSettingsDto,
} from '../dtos/admin-system-settings.dto'
import {
  createDefaultSystemSettings,
  readSystemSettingsFile,
  updateSystemSettingsFile,
} from '../repositories/system-settings-file.repository'
import { getIntegrationStatuses } from './integration-health.service'

function extractStoragePathFromUrl(url?: string): string | null {
  if (!url) return null
  const legacyBucket = process.env.SUPABASE_SYSTEM_ASSET_BUCKET || process.env.SUPABASE_QUESTION_IMAGE_BUCKET || 'question-images'
  for (const marker of [`/api/storage/assets/${storageBuckets.systemAssets}/`, `/storage/v1/object/public/${legacyBucket}/`]) {
    const index = url.indexOf(marker)
    if (index !== -1) return decodeURIComponent(url.slice(index + marker.length).split('?')[0])
  }
  return null
}

function presentationSettings(general: GeneralSettingsDto): GeneralSettingsDto {
  const logoPath = extractStoragePathFromUrl(general.logoUrl)
  return logoPath ? { ...general, logoUrl: publicAssetUrl(storageBuckets.systemAssets, logoPath) } : general
}

async function removeStoredSystemLogo(currentLogoUrl?: string): Promise<void> {
  const extracted = extractStoragePathFromUrl(currentLogoUrl)
  if (extracted) await removeObjectsFromBucket(storageBuckets.systemAssets, [extracted])
}

function detectLogoMimeType(bytes: Buffer): string | null {
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const webp = bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
  if (png) return 'image/png'
  if (jpeg) return 'image/jpeg'
  if (webp) return 'image/webp'
  return null
}

export async function getAdminSystemSettings(): Promise<AdminSystemSettingsDto> {
  const fileConfig = await readSystemSettingsFile()
  const integrations = await getIntegrationStatuses(fileConfig.ai.model)

  return {
    environment: appConfig.nodeEnv,
    general: presentationSettings(fileConfig.general),
    examDefaults: fileConfig.examDefaults,
    runtime: {
      heartbeatTimeoutSeconds: Math.round(examConfig.heartbeatTimeoutMs / 1000),
      accessTokenMinutes: AUTH_TOKEN_LIFETIMES.accessMinutes,
      refreshTokenDays: AUTH_TOKEN_LIFETIMES.refreshDays,
      evidenceUrlExpiryMinutes: Math.ceil(s3Config.urlExpirySeconds / 60),
    },
    ai: {
      provider: 'Google Gemini',
      model: fileConfig.ai.model,
      maxQuestionsPerRun: fileConfig.ai.maxQuestionsPerRun,
      timeoutSeconds: fileConfig.ai.timeoutSeconds || 120,
      judgeProvider: 'Judge0 CE',
      judgeTimeoutSeconds: Math.ceil(judge0Config.defaultTimeoutMs / 1000),
      judgeBatchSize: judge0Config.maxSubmissionsPerRequest,
    },
    uploads: {
      courseMaterialsMb: UPLOAD_LIMITS_MB.courseMaterials,
      aiSourcesMb: UPLOAD_LIMITS_MB.aiSources,
      questionImagesMb: UPLOAD_LIMITS_MB.questionImages,
      postAttachmentsMb: UPLOAD_LIMITS_MB.postAttachments,
      evidenceImagesMb: EVIDENCE_UPLOAD_LIMITS.fileSizeMb,
    },
    integrations,
    checkedAt: new Date(),
  }
}

export async function getPublicSystemSettings(): Promise<GeneralSettingsDto> {
  return presentationSettings((await readSystemSettingsFile()).general)
}

export async function getStoredExamDefaultsSettings(): Promise<ExamDefaultsSettingsDto> {
  return (await readSystemSettingsFile()).examDefaults
}

export async function initializeSystemSettings(): Promise<void> {
  const settings = await readSystemSettingsFile()
  examConfig.setHeartbeatTimeoutSeconds(settings.examDefaults.heartbeatTimeoutSeconds)
}

async function safeWriteAuditLog(
  userId: string,
  action: string,
  entityId: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    })

    if (user) {
      await writeAuditLog(prisma, {
        userId: user.id,
        action,
        entityType: 'SystemSettings',
        entityId,
        metadata: metadata ? JSON.parse(JSON.stringify(metadata)) : undefined,
      })
    }
  } catch (error) {
    logger.warn('Audit log write skipped for system settings', { error: String(error) })
  }
}

export async function updateGeneralSettings(
  userId: string,
  payload: UpdateGeneralSettingsDto,
): Promise<GeneralSettingsDto> {
  const updated = await updateSystemSettingsFile((current) => ({
    ...current,
    general: { ...current.general, ...payload },
  }))
  await safeWriteAuditLog(userId, 'UPDATE_SYSTEM_SETTINGS', 'GENERAL', payload as Record<string, unknown>)

  return updated.general
}

async function updateSystemLogoUrl(userId: string, logoUrl: string): Promise<GeneralSettingsDto> {
  const updated = await updateSystemSettingsFile((current) => ({
    ...current,
    general: { ...current.general, logoUrl },
  }))
  await safeWriteAuditLog(userId, 'UPDATE_SYSTEM_SETTINGS', 'GENERAL', {
    logo: logoUrl ? 'UPDATED' : 'REMOVED',
  })
  return updated.general
}

export async function uploadSystemLogo(
  userId: string,
  file?: Express.Multer.File,
): Promise<GeneralSettingsDto> {
  if (!file) throw new ValidationError('Vui lòng chọn ảnh logo')
  const detectedMimeType = detectLogoMimeType(file.buffer)
  if (!detectedMimeType) throw new ValidationError('Nội dung file logo không hợp lệ')

  const currentSettings = await readSystemSettingsFile()

  const extension = detectedMimeType === 'image/png' ? 'png' : detectedMimeType === 'image/jpeg' ? 'jpg' : 'webp'
  const newObjectName = `branding/system-logo-${randomUUID()}.${extension}`

  const storedLogo = await uploadBufferToBucket(
    storageBuckets.systemAssets,
    { ...file, mimetype: detectedMimeType },
    'branding',
    { publicUrl: true, objectName: newObjectName, upsert: true },
  )
  if (!storedLogo.publicUrl) throw new ValidationError('Không thể tạo đường dẫn logo công khai')

  await removeStoredSystemLogo(currentSettings.general.logoUrl)
  return updateSystemLogoUrl(userId, storedLogo.publicUrl)
}

export async function removeSystemLogo(userId: string): Promise<GeneralSettingsDto> {
  const currentSettings = await readSystemSettingsFile()
  await removeStoredSystemLogo(currentSettings.general.logoUrl)
  return updateSystemLogoUrl(userId, '')
}

export async function updateExamDefaultsSettings(
  userId: string,
  payload: UpdateExamDefaultsSettingsDto,
): Promise<ExamDefaultsSettingsDto> {
  const updated = await updateSystemSettingsFile((current) => ({
    ...current,
    examDefaults: { ...current.examDefaults, ...payload },
  }))
  examConfig.setHeartbeatTimeoutSeconds(updated.examDefaults.heartbeatTimeoutSeconds)
  await safeWriteAuditLog(userId, 'UPDATE_SYSTEM_SETTINGS', 'EXAM_DEFAULTS', payload as Record<string, unknown>)

  return updated.examDefaults
}

export async function updateAiSettings(
  userId: string,
  payload: UpdateAiSettingsDto,
): Promise<AiSettingsDto> {
  const updated = await updateSystemSettingsFile((current) => ({
    ...current,
    ai: { ...current.ai, ...payload },
  }))
  await safeWriteAuditLog(userId, 'UPDATE_SYSTEM_SETTINGS', 'AI', payload as Record<string, unknown>)

  return updated.ai
}

export async function resetDefaultSystemSettings(userId: string): Promise<AdminSystemSettingsDto> {
  const currentSettings = await readSystemSettingsFile()
  await removeStoredSystemLogo(currentSettings.general.logoUrl)
  const updated = await updateSystemSettingsFile(() => createDefaultSystemSettings())
  examConfig.setHeartbeatTimeoutSeconds(updated.examDefaults.heartbeatTimeoutSeconds)

  await safeWriteAuditLog(userId, 'RESET_SYSTEM_SETTINGS', 'SYSTEM', {
    resetAt: new Date().toISOString(),
  })

  return getAdminSystemSettings()
}
