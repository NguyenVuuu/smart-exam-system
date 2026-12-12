import { s3Config } from '../../../config/storage'
import { judge0Config } from '../../../config'
import prisma from '../../../lib/prisma'
import redis from '../../../lib/redis'
import type { IntegrationStatusDto } from '../dtos/admin-system-settings.dto'

const isConfigured = (value?: string) => Boolean(value?.trim())

const canReachDatabase = () => prisma.$queryRaw`SELECT 1`
  .then(() => true)
  .catch(() => false)

const canReachRedis = () => redis.ping()
  .then(() => true)
  .catch(() => false)

async function canReachJudge0(): Promise<boolean> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 3000)

  try {
    const baseUrl = judge0Config.baseUrl.replace(/\/+$/, '')
    const headers: Record<string, string> = judge0Config.apiKey
      ? { 'X-RapidAPI-Key': judge0Config.apiKey }
      : {}
    return (await fetch(`${baseUrl}/about`, { headers, signal: controller.signal })).ok
  } catch {
    return false
  } finally {
    clearTimeout(timeout)
  }
}

export async function getIntegrationStatuses(aiModel: string): Promise<IntegrationStatusDto[]> {
  const [databaseConnected, redisConnected, judgeConnected] = await Promise.all([
    canReachDatabase(),
    canReachRedis(),
    canReachJudge0(),
  ])
  const geminiConfigured = isConfigured(process.env.GEMINI_API_KEY)
  const storageConfigured = Boolean(s3Config.filesBucket && s3Config.evidenceBucket)

  return [
    {
      id: 'DATABASE',
      name: 'PostgreSQL',
      state: databaseConnected ? 'CONNECTED' : 'UNAVAILABLE',
      detail: databaseConnected ? 'Cơ sở dữ liệu đang hoạt động ổn định.' : 'Không thể kết nối cơ sở dữ liệu.',
    },
    {
      id: 'REDIS',
      name: 'Redis',
      state: redisConnected ? 'CONNECTED' : 'UNAVAILABLE',
      detail: redisConnected ? 'Bộ đệm phiên đăng nhập và realtime đang hoạt động.' : 'Không thể kết nối Redis.',
    },
    {
      id: 'GEMINI',
      name: 'Google Gemini AI',
      state: geminiConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: geminiConfigured ? `Mô hình AI ${aiModel} đã được cấu hình.` : 'Chưa cấu hình Gemini API.',
    },
    {
      id: 'JUDGE0',
      name: 'Judge0 CE',
      state: judgeConnected ? 'CONNECTED' : 'UNAVAILABLE',
      detail: judgeConnected ? 'Hệ thống chấm code tự động đang phản hồi.' : 'Dịch vụ chấm code chưa phản hồi.',
    },
    {
      id: 'COURSE_STORAGE',
      name: 'Amazon S3',
      state: storageConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: storageConfigured ? 'Kho tài liệu và hình ảnh đã được cấu hình.' : 'Thiếu cấu hình Amazon S3.',
    },
    {
      id: 'EVIDENCE_STORAGE',
      name: 'Amazon S3 Evidence',
      state: storageConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
      detail: storageConfigured
        ? 'Bằng chứng bắt buộc lưu trên Amazon S3.'
        : 'Chưa cấu hình Amazon S3 cho bằng chứng.',
    },
  ]
}
