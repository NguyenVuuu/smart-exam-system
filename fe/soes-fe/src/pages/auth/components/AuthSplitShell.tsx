import type { ReactNode } from 'react'
import { GraduationCap, Layers, Mail, Phone, ShieldCheck, Sparkles } from 'lucide-react'
import { useSystemSettingsStore } from '../../../store/systemSettingsStore'

interface AuthSplitShellProps {
  children: ReactNode
}

const HIGHLIGHTS = [
  {
    icon: ShieldCheck,
    title: 'Giám sát thi trực tuyến & AI',
    description: 'Xác minh khuôn mặt, giám sát webcam/màn hình và cảnh báo bất thường theo thời gian thực.',
  },
  {
    icon: Sparkles,
    title: 'Ngân hàng đề & Chấm điểm thông minh',
    description: 'Quản lý câu hỏi, sinh đề tự động, chấm bài trắc nghiệm và lập trình minh bạch.',
  },
  {
    icon: Layers,
    title: 'Cổng thống nhất cho toàn trường',
    description: 'Kết nối Sinh viên, Giảng viên, Giáo vụ và Quản trị viên trên cùng một nền tảng.',
  },
] as const

export default function AuthSplitShell({ children }: AuthSplitShellProps) {
  const systemSettings = useSystemSettingsStore((state) => state.settings)
  const orgName = systemSettings.organizationName || 'Cổng Khảo Thí Trực Tuyến'
  const slogan = systemSettings.slogan || 'Smart Online Examination System'
  const copyright = systemSettings.copyright || '© 2026 SOES - Smart Online Exam System'

  return (
    <div className="min-h-dvh bg-gradient-to-br from-slate-100 via-blue-50/50 to-indigo-50/70 px-4 py-6 sm:px-6 lg:px-8 flex flex-col items-center justify-center font-sans">
      <div className="w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-xl shadow-slate-900/5 border border-slate-200/80 grid grid-cols-1 lg:grid-cols-12">
        {/* Left brand panel */}
        <aside className="relative lg:col-span-5 bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 p-7 sm:p-9 lg:p-10 text-white flex flex-col justify-between overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-indigo-400/20 blur-2xl"
          />

          <div className="relative space-y-6">
            <div className="flex items-center gap-3.5">
              {systemSettings.logoUrl ? (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md">
                  <img src={systemSettings.logoUrl} alt="Logo" className="h-full w-full object-contain" />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-xs">
                  <GraduationCap className="h-6 w-6 text-white" />
                </div>
              )}
              <div className="min-w-0">
                <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-50">
                  SOES Platform
                </span>
                <p className="mt-1 truncate text-base font-bold leading-snug text-white">
                  {orgName}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-bold leading-tight tracking-tight text-white">
                Hệ thống thi trực tuyến an toàn &amp; minh bạch
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-blue-100/90">
                {slogan}
              </p>
            </div>

            <ul className="hidden lg:block space-y-4 pt-2">
              {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
                <li key={title} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20">
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-blue-100/85">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-6 pt-5 border-t border-white/15 text-xs text-blue-100/85 space-y-1.5">
            {(systemSettings.supportHotline || systemSettings.supportEmail) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {systemSettings.supportHotline && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone size={13} className="text-blue-200" />
                    <span className="font-medium text-white">{systemSettings.supportHotline}</span>
                  </span>
                )}
                {systemSettings.supportEmail && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail size={13} className="text-blue-200" />
                    <span className="font-medium text-white">{systemSettings.supportEmail}</span>
                  </span>
                )}
              </div>
            )}
            <p className="text-[11px] text-blue-200/80">{copyright}</p>
          </div>
        </aside>

        {/* Right form panel */}
        <main className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center bg-white">
          <div className="w-full max-w-md mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
