import { useEffect, useRef, useState } from 'react'
import { router } from 'expo-router'
import { ArrowLeft, CheckCircle2, KeyRound, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react-native'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputKeyPressEvent,
} from 'react-native'
import { apiClient } from '../../src/api/client'
import { SystemLogo } from '../../src/components/ui/SystemLogo'
import type { ApiResponse } from '../../src/types/auth.types'

type Step = 'identify' | 'verify' | 'reset' | 'done'

const STEPS: Array<{ id: Exclude<Step, 'done'>; label: string }> = [
  { id: 'identify', label: 'Tài khoản' },
  { id: 'verify', label: 'Mã OTP' },
  { id: 'reset', label: 'Mật khẩu' },
]

function extractError(err: unknown, fallback: string): string {
  const axiosErr = err as { response?: { data?: { message?: string } }; message?: string }
  return axiosErr?.response?.data?.message || fallback
}

export default function ForgotPasswordScreen() {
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
  const otpRefs = useRef<Array<React.ElementRef<typeof TextInput> | null>>([])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const otpCode = otpDigits.join('')
  const activeStepIndex = step === 'identify' ? 0 : step === 'verify' ? 1 : step === 'reset' ? 2 : 3

  async function handleRequestOtp() {
    const trimmed = identifier.trim()
    if (!trimmed) {
      setError('Vui lòng nhập mã tài khoản hoặc email đã liên kết.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const { data } = await apiClient.post<
        ApiResponse<{ maskedEmail: string; expiresInSeconds: number; resendCooldownSeconds: number }>
      >('/auth/forgot-password', { identifier: trimmed })
      setMaskedEmail(data.data.maskedEmail)
      setCooldown(data.data.resendCooldownSeconds)
      setOtpDigits(['', '', '', '', '', ''])
      setStep('verify')
      setTimeout(() => otpRefs.current[0]?.focus(), 100)
    } catch (err) {
      setError(extractError(err, 'Không thể gửi mã xác thực. Vui lòng thử lại.'))
    } finally {
      setSubmitting(false)
    }
  }

  function handleOtpChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, '')
    setError(null)
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6)
      const next = ['', '', '', '', '', '']
      for (let i = 0; i < pasted.length; i += 1) {
        next[i] = pasted[i] ?? ''
      }
      setOtpDigits(next)
      otpRefs.current[Math.min(pasted.length, 5)]?.focus()
      return
    }
    const digit = cleaned.slice(-1)
    setOtpDigits((prev) => {
      const next = [...prev]
      next[index] = digit
      return next
    })
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus()
    }
  }

  function handleOtpKeyPress(index: number, event: TextInputKeyPressEvent) {
    if (event.nativeEvent.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus()
    }
  }

  async function handleVerifyOtp() {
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
    } catch (err) {
      setError(extractError(err, 'Mã xác thực không hợp lệ hoặc đã hết hạn.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResetPassword() {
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
    } catch (err) {
      setError(extractError(err, 'Không thể đặt lại mật khẩu. Vui lòng thử lại.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-white"
    >
      <ScrollView
        contentContainerClassName="flex-grow px-6 pt-14 pb-10"
        keyboardShouldPersistTaps="handled"
      >
        {/* Top bar */}
        <View className="flex-row items-center justify-between mb-6">
          <TouchableOpacity
            onPress={() => router.back()}
            className="flex-row items-center gap-1.5 py-1"
            activeOpacity={0.7}
          >
            <ArrowLeft size={18} color="#475569" />
            <Text className="text-sm font-semibold text-slate-600">Đăng nhập</Text>
          </TouchableOpacity>
          <View className="flex-row items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1">
            <KeyRound size={13} color="#1d4ed8" />
            <Text className="text-xs font-semibold text-blue-700">Khôi phục mật khẩu</Text>
          </View>
        </View>

        {/* Logo */}
        <View className="items-center mb-6">
          <SystemLogo size={64} />
        </View>

        {/* Stepper */}
        {step !== 'done' && (
          <View className="flex-row gap-2 mb-6">
            {STEPS.map((item, idx) => {
              const completed = idx < activeStepIndex
              const current = idx === activeStepIndex
              return (
                <View
                  key={item.id}
                  className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border py-2 px-2 ${
                    current
                      ? 'border-blue-200 bg-blue-50'
                      : completed
                        ? 'border-emerald-200 bg-emerald-50'
                        : 'border-slate-100 bg-slate-50'
                  }`}
                >
                  <View
                    className={`h-5 w-5 rounded-full items-center justify-center ${
                      current ? 'bg-blue-600' : completed ? 'bg-emerald-600' : 'bg-slate-200'
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-bold ${
                        current || completed ? 'text-white' : 'text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    className={`text-xs font-semibold ${
                      current ? 'text-blue-700' : completed ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {item.label}
                  </Text>
                </View>
              )
            })}
          </View>
        )}

        {/* Error banner */}
        {error ? (
          <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex-row items-center justify-between mb-4">
            <Text className="text-red-600 text-sm flex-1">{error}</Text>
            <TouchableOpacity onPress={() => setError(null)} className="ml-2">
              <X size={18} color="#f87171" />
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Step 1: Identify */}
        {step === 'identify' && (
          <View className="gap-4">
            <View>
              <Text className="text-2xl font-bold text-slate-900">Quên mật khẩu?</Text>
              <Text className="text-sm text-slate-500 mt-1 leading-5">
                Nhập mã tài khoản hoặc email đã liên kết. Hệ thống sẽ gửi mã xác thực 6 chữ số về hộp thư của bạn.
              </Text>
            </View>

            <View>
              <Text className="text-sm font-medium text-slate-700 mb-1.5">
                Mã tài khoản hoặc Email
              </Text>
              <View className="flex-row items-center border border-slate-200 rounded-xl bg-slate-50 px-3.5">
                <Mail size={18} color="#94a3b8" />
                <TextInput
                  className="flex-1 h-12 px-3 text-slate-800"
                  style={{ fontSize: 15, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center' }}
                  placeholder="VD: SV001 hoặc ten@truong.edu.vn"
                  placeholderTextColor="#94a3b8"
                  value={identifier}
                  onChangeText={(v) => {
                    setIdentifier(v)
                    if (error) setError(null)
                  }}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleRequestOtp()}
                />
              </View>
            </View>

            <TouchableOpacity
              onPress={() => void handleRequestOtp()}
              disabled={submitting || !identifier.trim()}
              className={`rounded-xl py-4 items-center mt-2 ${
                submitting || !identifier.trim() ? 'bg-blue-300' : 'bg-blue-600'
              }`}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-semibold text-base">
                  Gửi mã xác thực về email
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Step 2: Verify OTP */}
        {step === 'verify' && (
          <View className="gap-5">
            <View>
              <Text className="text-2xl font-bold text-slate-900">Nhập mã xác thực</Text>
              <Text className="text-sm text-slate-500 mt-1 leading-5">
                Mã gồm 6 chữ số đã được gửi tới{' '}
                <Text className="font-semibold text-slate-800">{maskedEmail}</Text>. Mã có hiệu lực trong 10 phút.
              </Text>
            </View>

            <View className="flex-row justify-between gap-2">
              {otpDigits.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(el) => {
                    otpRefs.current[index] = el
                  }}
                  value={digit}
                  onChangeText={(v) => handleOtpChange(index, v)}
                  onKeyPress={(e) => handleOtpKeyPress(index, e)}
                  keyboardType="number-pad"
                  maxLength={6}
                  textAlign="center"
                  style={{
                    fontSize: 22,
                    paddingVertical: 0,
                    paddingHorizontal: 0,
                    textAlign: 'center',
                    includeFontPadding: false,
                    textAlignVertical: 'center',
                  }}
                  className="flex-1 h-14 rounded-xl border border-slate-200 bg-slate-50 font-bold text-blue-700"
                />
              ))}
            </View>

            <TouchableOpacity
              onPress={() => void handleVerifyOtp()}
              disabled={submitting || otpCode.length < 6}
              className={`rounded-xl py-4 items-center ${
                submitting || otpCode.length < 6 ? 'bg-blue-300' : 'bg-blue-600'
              }`}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-semibold text-base">Xác nhận mã OTP</Text>
              )}
            </TouchableOpacity>

            <View className="flex-row items-center justify-between pt-1">
              <TouchableOpacity
                onPress={() => {
                  setStep('identify')
                  setError(null)
                }}
              >
                <Text className="text-xs font-semibold text-slate-600">Đổi tài khoản / email</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={cooldown > 0 || submitting}
                onPress={() => void handleRequestOtp()}
                className="flex-row items-center gap-1"
              >
                <RefreshCw size={13} color={cooldown > 0 ? '#94a3b8' : '#2563eb'} />
                <Text
                  className={`text-xs font-semibold ${
                    cooldown > 0 ? 'text-slate-400' : 'text-blue-600'
                  }`}
                >
                  {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : 'Gửi lại mã mới'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Step 3: Reset password */}
        {step === 'reset' && (
          <View className="gap-4">
            <View>
              <View className="self-start flex-row items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 mb-2">
                <ShieldCheck size={14} color="#047857" />
                <Text className="text-xs font-semibold text-emerald-700">
                  Đã xác thực {maskedEmail}
                </Text>
              </View>
              <Text className="text-2xl font-bold text-slate-900">Đặt mật khẩu mới</Text>
              <Text className="text-sm text-slate-500 mt-1 leading-5">
                Tạo mật khẩu mới có ít nhất 6 ký tự cho tài khoản của bạn.
              </Text>
            </View>

            <View>
              <Text className="text-sm font-medium text-slate-700 mb-1.5">Mật khẩu mới</Text>
              <View className="flex-row items-center border border-slate-200 rounded-xl bg-slate-50">
                <TextInput
                  className="flex-1 h-12 px-4 text-slate-800"
                  style={{ fontSize: 15, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center' }}
                  placeholder="Tối thiểu 6 ký tự"
                  placeholderTextColor="#94a3b8"
                  value={newPassword}
                  onChangeText={(v) => {
                    setNewPassword(v)
                    if (error) setError(null)
                  }}
                  secureTextEntry={!showNewPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowNewPassword((prev) => !prev)}
                  className="px-4 py-3.5"
                >
                  <Text className="text-slate-400 text-sm">{showNewPassword ? 'Ẩn' : 'Hiện'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View>
              <Text className="text-sm font-medium text-slate-700 mb-1.5">Xác nhận mật khẩu mới</Text>
              <View className="flex-row items-center border border-slate-200 rounded-xl bg-slate-50">
                <TextInput
                  className="flex-1 h-12 px-4 text-slate-800"
                  style={{ fontSize: 15, paddingVertical: 0, includeFontPadding: false, textAlignVertical: 'center' }}
                  placeholder="Nhập lại mật khẩu mới"
                  placeholderTextColor="#94a3b8"
                  value={confirmPassword}
                  onChangeText={(v) => {
                    setConfirmPassword(v)
                    if (error) setError(null)
                  }}
                  secureTextEntry={!showConfirmPassword}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleResetPassword()}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword((prev) => !prev)}
                  className="px-4 py-3.5"
                >
                  <Text className="text-slate-400 text-sm">
                    {showConfirmPassword ? 'Ẩn' : 'Hiện'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => void handleResetPassword()}
              disabled={submitting}
              className={`rounded-xl py-4 items-center mt-2 ${
                submitting ? 'bg-blue-300' : 'bg-blue-600'
              }`}
              activeOpacity={0.8}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text className="text-white font-semibold text-base">Đặt lại mật khẩu</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Step 4: Done */}
        {step === 'done' && (
          <View className="items-center py-6 gap-4">
            <View className="h-16 w-16 rounded-2xl bg-emerald-50 border border-emerald-200 items-center justify-center">
              <CheckCircle2 size={32} color="#059669" />
            </View>
            <View className="items-center">
              <Text className="text-2xl font-bold text-slate-900">Đặt lại mật khẩu thành công</Text>
              <Text className="text-sm text-slate-500 mt-1.5 text-center leading-5">
                Mật khẩu của bạn đã được cập nhật. Bạn có thể đăng nhập ngay bằng mật khẩu mới.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.replace('/(auth)/login')}
              className="w-full rounded-xl bg-blue-600 py-4 items-center mt-2"
              activeOpacity={0.8}
            >
              <Text className="text-white font-semibold text-base">Đi tới trang đăng nhập</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
