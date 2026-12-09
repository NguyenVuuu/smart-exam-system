import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { apiClient } from '../../api/axios'
import { getApiErrorMessage } from '../../api/errors'
import AuthSplitShell from './components/AuthSplitShell'

type Step = 'identify' | 'verify' | 'reset' | 'done'

const STEPS: Array<{ id: Exclude<Step, 'done'>; label: string }> = [
  { id: 'identify', label: 'Tài khoản' },
  { id: 'verify', label: 'Mã OTP' },
  { id: 'reset', label: 'Mật khẩu mới' },
]

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('identify')
  const [identifier, setIdentifier] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const otpRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  const otpCode = otpDigits.join('')

  const handleRequestOtp = async (event?: FormEvent) => {
    event?.preventDefault()
    const trimmed = identifier.trim()
    if (!trimmed) {
      setError('Vui lòng nhập mã đăng nhập hoặc địa chỉ email đã liên kết.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const { data } = await apiClient.post<{
        data: { maskedEmail: string; expiresInSeconds: number; resendCooldownSeconds: number }
      }>('/auth/forgot-password', { identifier: trimmed })
      setMaskedEmail(data.data.maskedEmail)
      setCooldown(data.data.resendCooldownSeconds)
      setOtpDigits(['', '', '', '', '', ''])
      setStep('verify')
      toast.success(`Đã gửi mã xác thực 6 số tới ${data.data.maskedEmail}`)
      window.setTimeout(() => otpRefs.current[0]?.focus(), 50)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể gửi mã xác thực. Vui lòng thử lại.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleOtpChange = (index: number, rawValue: string) => {
    const digit = rawValue.replace(/\D/g, '').slice(-1)
    setError(null)
    setOtpDigits((prev) => {
      const next = [...prev]
      next[index] = digit
      return next
    })
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  const handleOtpKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
    if (event.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  const handleOtpPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    event.preventDefault()
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i] ?? ''
    }
    setOtpDigits(next)
    setError(null)
    otpRefs.current[Math.min(pasted.length, 5)]?.focus()
  }

  const handleVerifyOtp = async (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(otpCode)) {
      setError('Vui lòng nhập đủ 6 chữ số mã xác thực.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await apiClient.post('/auth/verify-reset-code', {
        identifier: identifier.trim(),
        code: otpCode,
      })
      setStep('reset')
      toast.success('Xác thực mã OTP thành công. Hãy đặt mật khẩu mới.')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Mã xác thực không hợp lệ hoặc đã hết hạn.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleResetPassword = async (event: FormEvent) => {
    event.preventDefault()
    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await apiClient.post('/auth/reset-password', {
        identifier: identifier.trim(),
        code: otpCode,
        newPassword,
      })
      setStep('done')
      toast.success('Đặt lại mật khẩu thành công!')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Không thể đặt lại mật khẩu. Vui lòng thử lại.'))
    } finally {
      setSubmitting(false)
    }
  }

  const activeStepIndex = step === 'identify' ? 0 : step === 'verify' ? 1 : step === 'reset' ? 2 : 3

  return (
    <AuthSplitShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Quay lại đăng nhập</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <KeyRound size={13} />
            <span>Khôi phục mật khẩu</span>
          </span>
        </div>

        {/* Stepper */}
        {step !== 'done' && (
          <ol className="grid grid-cols-3 gap-2">
            {STEPS.map((item, idx) => {
              const completed = idx < activeStepIndex
              const current = idx === activeStepIndex
              return (
                <li
                  key={item.id}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    current
                      ? 'border-blue-200 bg-blue-50 text-blue-700'
                      : completed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-100 bg-slate-50 text-slate-400'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      current
                        ? 'bg-blue-600 text-white'
                        : completed
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="truncate">{item.label}</span>
                </li>
              )
            })}
          </ol>
        )}

        {/* Step 1: Identify account */}
        {step === 'identify' && (
          <form onSubmit={handleRequestOtp} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Quên mật khẩu?
              </h1>
              <p className="text-sm text-slate-500">
                Nhập mã đăng nhập hoặc email đã liên kết với tài khoản. Hệ thống sẽ gửi mã xác thực 6 chữ số về hộp thư của bạn.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-identifier" className="block text-sm font-semibold text-slate-700">
                Mã đăng nhập hoặc Email
              </label>
              <div className="relative">
                <Mail
                  size={17}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="reset-identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder="VD: SV001 hoặc ten@truong.edu.vn"
                  autoComplete="username"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:bg-white"
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:bg-blue-400 transition-colors cursor-pointer"
            >
              {submitting ? 'Đang gửi mã xác thực...' : 'Gửi mã xác thực về email'}
            </button>
          </form>
        )}

        {/* Step 2: Verify 6-digit OTP */}
        {step === 'verify' && (
          <form onSubmit={handleVerifyOtp} noValidate className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Nhập mã xác thực
              </h1>
              <p className="text-sm text-slate-500">
                Mã gồm 6 chữ số đã được gửi tới email{' '}
                <strong className="font-semibold text-slate-800">{maskedEmail}</strong>. Mã có hiệu lực trong 10 phút.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
                Mã xác thực OTP (6 chữ số)
              </label>
              <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      otpRefs.current[index] = el
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    aria-label={`Chữ số thứ ${index + 1}`}
                    value={digit}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    onPaste={handleOtpPaste}
                    className="h-12 sm:h-14 w-full rounded-xl border border-slate-200 bg-slate-50/70 text-center font-mono text-xl font-bold text-blue-700 outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                  />
                ))}
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || otpCode.length < 6}
              className="h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:bg-blue-300 transition-colors cursor-pointer"
            >
              {submitting ? 'Đang kiểm tra mã...' : 'Xác nhận mã OTP'}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => {
                  setStep('identify')
                  setError(null)
                }}
                className="font-semibold text-slate-600 hover:text-blue-600 cursor-pointer"
              >
                Đổi tài khoản / email
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => void handleRequestOtp()}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:text-blue-700 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw size={13} className={submitting ? 'animate-spin' : ''} />
                <span>{cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã mới'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Step 3: Set new password */}
        {step === 'reset' && (
          <form onSubmit={handleResetPassword} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                <ShieldCheck size={14} />
                <span>Đã xác thực email {maskedEmail}</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Đặt mật khẩu mới
              </h1>
              <p className="text-sm text-slate-500">
                Tạo mật khẩu mới có ít nhất 6 ký tự. Tất cả phiên đăng nhập cũ sẽ tự động đăng xuất để bảo vệ tài khoản.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-password" className="block text-sm font-semibold text-slate-700">
                Mật khẩu mới
              </label>
              <div className="relative">
                <Lock
                  size={17}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)..."
                  autoComplete="new-password"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-password" className="block text-sm font-semibold text-slate-700">
                Xác nhận mật khẩu mới
              </label>
              <div className="relative">
                <Lock
                  size={17}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder="Nhập lại mật khẩu mới..."
                  autoComplete="new-password"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 text-sm text-slate-900 outline-none transition-colors focus:border-blue-500 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:bg-blue-400 transition-colors cursor-pointer"
            >
              {submitting ? 'Đang cập nhật mật khẩu...' : 'Đặt lại mật khẩu'}
            </button>
          </form>
        )}

        {/* Step 4: Done */}
        {step === 'done' && (
          <div className="py-4 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
              <CheckCircle2 size={32} />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Đặt lại mật khẩu thành công
              </h1>
              <p className="text-sm text-slate-500">
                Mật khẩu của bạn đã được cập nhật. Bạn có thể đăng nhập ngay bằng mật khẩu mới.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Đi tới trang đăng nhập
            </button>
          </div>
        )}
      </div>
    </AuthSplitShell>
  )
}
