import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowRight, Eye, EyeOff, Lock, LogIn, UserRound } from 'lucide-react'
import { useLogin } from '../../auth/hooks/useLogin'
import AuthSplitShell from './components/AuthSplitShell'

const loginSchema = z.object({
  username: z.string().min(1, 'Vui lòng nhập mã đăng nhập'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const { login, isLoading } = useLogin()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  })

  return (
    <AuthSplitShell>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <LogIn size={14} />
            <span>Đăng nhập hệ thống</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Chào mừng trở lại
          </h1>
          <p className="text-sm text-slate-500">
            Nhập mã tài khoản và mật khẩu để truy cập cổng học tập, giảng dạy hoặc quản trị.
          </p>
        </div>

        <form onSubmit={handleSubmit(login)} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="username" className="block text-sm font-semibold text-slate-700">
              Mã đăng nhập
            </label>
            <div className="relative">
              <UserRound
                size={17}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                {...register('username')}
                id="username"
                type="text"
                autoComplete="username"
                placeholder="Nhập mã sinh viên, giảng viên hoặc quản trị..."
                className={`h-11 w-full rounded-xl border pl-10 pr-3.5 text-sm text-slate-900 outline-none transition-colors ${
                  errors.username
                    ? 'border-rose-400 bg-rose-50/60 focus:border-rose-500'
                    : 'border-slate-200 bg-slate-50/70 focus:border-blue-500 focus:bg-white'
                }`}
              />
            </div>
            {errors.username && (
              <p className="text-xs text-rose-600">{errors.username.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="password" className="block text-sm font-semibold text-slate-700">
                Mật khẩu
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <div className="relative">
              <Lock
                size={17}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                {...register('password')}
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Nhập mật khẩu của bạn..."
                className={`h-11 w-full rounded-xl border pl-10 pr-11 text-sm text-slate-900 outline-none transition-colors ${
                  errors.password
                    ? 'border-rose-400 bg-rose-50/60 focus:border-rose-500'
                    : 'border-slate-200 bg-slate-50/70 focus:border-blue-500 focus:bg-white'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {errors.password && (
              <p className="text-xs text-rose-600">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="mt-2 h-11 w-full rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 disabled:bg-blue-400 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{isLoading ? 'Đang xác thực...' : 'Đăng nhập'}</span>
            {!isLoading && <ArrowRight size={16} />}
          </button>
        </form>

        <div className="rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 text-xs leading-relaxed text-slate-500">
          Nếu chưa có tài khoản hoặc chưa liên kết email khôi phục, vui lòng liên hệ bộ phận giáo vụ hoặc quản trị hệ thống để được hỗ trợ.
        </div>
      </div>
    </AuthSplitShell>
  )
}
