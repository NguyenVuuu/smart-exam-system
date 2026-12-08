import { BookOpen, ClipboardList, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

interface DashboardGreetingProps {
  fullName: string
}

export default function DashboardGreeting({ fullName }: DashboardGreetingProps) {
  const navigate = useNavigate()

  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white shadow-md sm:p-7">
      <div className="pointer-events-none absolute right-0 top-0 h-56 w-56 -translate-y-6 translate-x-6 rounded-full bg-white/10 blur-2xl" />
      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-blue-50 backdrop-blur-xs">
            <Sparkles size={13} />
            <span>Cổng học tập &amp; thi trực tuyến</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            Xin chào, {fullName} 👋
          </h1>
          <p className="mt-1 text-sm text-blue-100">
            Theo dõi lớp học phần, lịch thi sắp tới và kết quả học tập của bạn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/student/subjects')}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/25 cursor-pointer"
          >
            <BookOpen size={15} />
            <span>Môn học</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/student/exams')}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-blue-700 shadow-xs transition-colors hover:bg-blue-50 cursor-pointer"
          >
            <ClipboardList size={15} />
            <span>Bài thi</span>
          </button>
        </div>
      </div>
    </section>
  )
}
