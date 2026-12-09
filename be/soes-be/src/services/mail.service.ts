import nodemailer from 'nodemailer'
import { AppError } from '../errors/AppError'
import { logger } from '../lib/logger'
import { getPublicSystemSettings } from '../modules/admin-system-settings/services/admin-system-settings.service'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getSmtpConfig() {
  const user = process.env.SMTP_USER?.trim() ?? ''
  const pass = process.env.SMTP_PASS?.trim() ?? ''
  const host = process.env.SMTP_HOST?.trim() || (user ? 'smtp.gmail.com' : '')
  const port = Number(process.env.SMTP_PORT ?? '587')
  const secure = process.env.SMTP_SECURE === 'true' || port === 465
  const from = process.env.SMTP_FROM?.trim() || ''

  return {
    configured: Boolean(host && user && pass),
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    secure,
    user,
    pass,
    from,
  }
}

export interface PasswordResetMailParams {
  to: string
  fullName: string
  username: string
  code: string
  expiresMinutes: number
}

export function buildPasswordResetEmailHtml(
  params: PasswordResetMailParams,
  brand: {
    organizationName: string
    slogan: string
    supportEmail?: string
    supportHotline?: string
    copyright: string
  },
): string {
  const orgName = escapeHtml(brand.organizationName)
  const slogan = escapeHtml(brand.slogan)
  const fullName = escapeHtml(params.fullName)
  const username = escapeHtml(params.username)
  const code = escapeHtml(params.code)
  const copyright = escapeHtml(brand.copyright)

  const supportParts: string[] = []
  if (brand.supportHotline) {
    supportParts.push(`Hotline: <strong>${escapeHtml(brand.supportHotline)}</strong>`)
  }
  if (brand.supportEmail) {
    supportParts.push(`Email: <strong>${escapeHtml(brand.supportEmail)}</strong>`)
  }
  const supportLine = supportParts.length
    ? `<p style="margin:6px 0 0;font-size:12px;color:#64748b;">Hỗ trợ kỹ thuật: ${supportParts.join(' &middot; ')}</p>`
    : ''

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mã xác thực đặt lại mật khẩu - ${orgName}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 60%,#3b82f6 100%);padding:28px 32px;text-align:left;">
              <div style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:rgba(255,255,255,0.16);color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
                SOES &bull; Bảo mật tài khoản
              </div>
              <h1 style="margin:12px 0 4px;font-size:22px;line-height:1.3;font-weight:700;color:#ffffff;">
                ${orgName}
              </h1>
              <p style="margin:0;font-size:13px;color:rgba(255,255,255,0.88);">
                ${slogan}
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#0f172a;">
                Xin chào <strong>${fullName}</strong>,
              </p>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#334155;">
                Hệ thống vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong style="color:#0f172a;">${username}</strong>. Vui lòng nhập mã xác thực 6 chữ số dưới đây trên trang khôi phục mật khẩu để tiếp tục:
              </p>

              <!-- OTP Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                <tr>
                  <td align="center" style="background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:14px;padding:22px 16px;">
                    <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#1e40af;">
                      Mã xác thực đặt lại mật khẩu
                    </p>
                    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#1d4ed8;padding-left:10px;">
                      ${code}
                    </div>
                    <p style="margin:10px 0 0;font-size:12px;color:#475569;">
                      Mã có hiệu lực trong <strong>${params.expiresMinutes} phút</strong> &middot; Chỉ sử dụng một lần
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Security note -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 8px;">
                <tr>
                  <td style="background-color:#f8fafc;border-left:4px solid #2563eb;border-radius:0 10px 10px 0;padding:14px 16px;">
                    <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#0f172a;">
                      Lưu ý bảo mật
                    </p>
                    <p style="margin:0;font-size:12.5px;line-height:1.6;color:#475569;">
                      Tuyệt đối không chia sẻ mã xác thực này cho bất kỳ ai. Nếu bạn không thực hiện yêu cầu đặt lại mật khẩu, hãy bỏ qua email này — mật khẩu hiện tại của bạn vẫn được giữ nguyên an toàn.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#64748b;">
                Đây là email tự động từ hệ thống ${orgName}. Vui lòng không trả lời trực tiếp email này.
              </p>
              ${supportLine}
              <p style="margin:10px 0 0;font-size:11px;color:#94a3b8;">
                ${copyright}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export async function sendPasswordResetOtpEmail(params: PasswordResetMailParams): Promise<{ delivered: boolean }> {
  const settings = await getPublicSystemSettings().catch(() => null)
  const brand = {
    organizationName: settings?.organizationName || 'Cổng Khảo Thí Trực Tuyến SOES',
    slogan: settings?.slogan || 'Smart Online Examination System',
    supportEmail: settings?.supportEmail || undefined,
    supportHotline: settings?.supportHotline || undefined,
    copyright: settings?.copyright || '© 2026 SOES - Smart Online Exam System',
  }

  const smtp = getSmtpConfig()
  if (!smtp.configured) {
    if (process.env.NODE_ENV === 'production') {
      throw new AppError(503, 'Dịch vụ gửi email chưa được cấu hình. Vui lòng liên hệ quản trị viên.')
    }
    logger.warn('SMTP not configured — logging password reset OTP for local development', {
      to: params.to,
      username: params.username,
      code: params.code,
      expiresMinutes: params.expiresMinutes,
    })
    return { delivered: false }
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  })

  const html = buildPasswordResetEmailHtml(params, brand)
  const text = [
    `Xin chào ${params.fullName},`,
    '',
    `Mã xác thực đặt lại mật khẩu cho tài khoản ${params.username} tại ${brand.organizationName} là: ${params.code}`,
    `Mã có hiệu lực trong ${params.expiresMinutes} phút. Không chia sẻ mã này cho bất kỳ ai.`,
    '',
    'Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.',
  ].join('\n')

  try {
    await transporter.sendMail({
      from: smtp.from || `"${brand.organizationName}" <${smtp.user}>`,
      to: params.to,
      subject: `[${brand.organizationName}] Mã xác thực đặt lại mật khẩu: ${params.code}`,
      text,
      html,
    })
    logger.info('Password reset OTP email sent', { to: params.to, username: params.username })
    return { delivered: true }
  } catch (error) {
    logger.error('Failed to send password reset OTP email', {
      to: params.to,
      error: error instanceof Error ? error.message : String(error),
    })
    throw new AppError(502, 'Không thể gửi email xác thực lúc này. Vui lòng thử lại sau.')
  }
}
