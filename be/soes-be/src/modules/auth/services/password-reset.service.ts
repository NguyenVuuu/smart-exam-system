import crypto from 'node:crypto'
import bcrypt from 'bcrypt'
import redis, { refreshTokenStore } from '../../../lib/redis'
import { AppError, ForbiddenError, NotFoundError } from '../../../errors/AppError'
import { logger } from '../../../lib/logger'
import { sendPasswordResetOtpEmail } from '../../../services/mail.service'
import * as repo from '../repositories/auth.repository'

const SALT_ROUNDS = 10
const OTP_TTL_SECONDS = 10 * 60
const RESEND_COOLDOWN_SECONDS = 60
const MAX_VERIFY_ATTEMPTS = 5
const OTP_PREFIX = 'pwdreset:otp:'
const COOLDOWN_PREFIX = 'pwdreset:cooldown:'

interface StoredResetOtp {
  codeHash: string
  attempts: number
  email: string
}

function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code.trim()).digest('hex')
}

export function maskEmail(email: string): string {
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 1) return `***${trimmed.slice(Math.max(atIndex, 0))}`
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex)
  const visible = local.length <= 3 ? local.slice(0, 1) : local.slice(0, 2)
  const tail = local.length >= 6 ? local.slice(-1) : ''
  return `${visible}***${tail}${domain}`
}

async function resolveResetUser(identifier: string) {
  const user = await repo.findUserByIdentifier(identifier)
  if (!user) {
    throw new NotFoundError('Không tìm thấy tài khoản khớp với mã đăng nhập hoặc email này')
  }
  if (user.status !== 'ACTIVE') {
    throw new ForbiddenError('Tài khoản đang bị khóa hoặc ngừng hoạt động')
  }
  if (!user.email || !user.email.trim()) {
    throw new AppError(400, 'Tài khoản chưa liên kết địa chỉ email. Vui lòng liên hệ quản trị viên để được cấp lại mật khẩu')
  }
  return { ...user, email: user.email.trim() }
}

export async function requestPasswordReset(identifier: string): Promise<{
  maskedEmail: string
  expiresInSeconds: number
  resendCooldownSeconds: number
}> {
  const user = await resolveResetUser(identifier)

  const cooldownKey = `${COOLDOWN_PREFIX}${user.id}`
  const remainingCooldown = await redis.ttl(cooldownKey)
  if (remainingCooldown > 0) {
    throw new AppError(429, `Vui lòng đợi ${remainingCooldown} giây trước khi gửi lại mã xác thực`)
  }

  const code = String(crypto.randomInt(100000, 1000000))
  const otpPayload: StoredResetOtp = {
    codeHash: hashCode(code),
    attempts: 0,
    email: user.email,
  }

  await sendPasswordResetOtpEmail({
    to: user.email,
    fullName: user.fullName,
    username: user.username ?? user.email,
    code,
    expiresMinutes: Math.round(OTP_TTL_SECONDS / 60),
  })

  await redis.set(`${OTP_PREFIX}${user.id}`, JSON.stringify(otpPayload), 'EX', OTP_TTL_SECONDS)
  await redis.set(cooldownKey, '1', 'EX', RESEND_COOLDOWN_SECONDS)

  return {
    maskedEmail: maskEmail(user.email),
    expiresInSeconds: OTP_TTL_SECONDS,
    resendCooldownSeconds: RESEND_COOLDOWN_SECONDS,
  }
}

async function validateResetCode(userId: string, code: string): Promise<void> {
  const otpKey = `${OTP_PREFIX}${userId}`
  const raw = await redis.get(otpKey)
  if (!raw) {
    throw new AppError(400, 'Mã xác thực đã hết hạn hoặc không tồn tại. Vui lòng gửi lại mã mới')
  }

  const stored = JSON.parse(raw) as StoredResetOtp
  if (stored.attempts >= MAX_VERIFY_ATTEMPTS) {
    await redis.del(otpKey)
    throw new AppError(400, 'Bạn đã nhập sai mã quá nhiều lần. Vui lòng yêu cầu gửi lại mã mới')
  }

  const expected = Buffer.from(stored.codeHash, 'hex')
  const actual = Buffer.from(hashCode(code), 'hex')
  const matched = expected.length === actual.length && crypto.timingSafeEqual(expected, actual)

  if (!matched) {
    const nextAttempts = stored.attempts + 1
    if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
      await redis.del(otpKey)
      throw new AppError(400, 'Mã xác thực không chính xác và đã bị hủy do nhập sai quá 5 lần. Vui lòng gửi lại mã mới')
    }
    const ttl = await redis.ttl(otpKey)
    await redis.set(
      otpKey,
      JSON.stringify({ ...stored, attempts: nextAttempts }),
      'EX',
      ttl > 0 ? ttl : OTP_TTL_SECONDS,
    )
    throw new AppError(400, `Mã xác thực không chính xác (còn ${MAX_VERIFY_ATTEMPTS - nextAttempts} lần thử)`)
  }
}

export async function verifyPasswordResetCode(identifier: string, code: string): Promise<{ verified: true }> {
  const user = await resolveResetUser(identifier)
  await validateResetCode(user.id, code)
  return { verified: true }
}

export async function confirmPasswordReset(
  identifier: string,
  code: string,
  newPassword: string,
): Promise<void> {
  const user = await resolveResetUser(identifier)
  await validateResetCode(user.id, code)

  const hashed = await bcrypt.hash(newPassword, SALT_ROUNDS)
  await repo.updateUserPassword(user.id, hashed)
  await Promise.all([
    redis.del(`${OTP_PREFIX}${user.id}`),
    redis.del(`${COOLDOWN_PREFIX}${user.id}`),
    refreshTokenStore.deleteAllRoles(user.id),
  ])

  logger.info('Password reset completed via email OTP', { userId: user.id, username: user.username })
}
