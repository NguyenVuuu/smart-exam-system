import { ArrowRight, Calendar } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { UpcomingExam } from '../types/dashboard.types'

interface UpcomingExamListProps {
  exams: UpcomingExam[]
}

export default function UpcomingExamList({ exams }: UpcomingExamListProps) {
  const navigate = useNavigate()
  const visibleExams = exams.slice(0, 5)

  return (
    <div className="flex flex-1 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Calendar size={16} className="text-blue-600" />
          Bài thi sắp diễn ra
        </h3>
        <button
          type="button"
          onClick={() => navigate('/student/exams')}
          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700"
        >
          <span>Xem lịch thi</span>
          <ArrowRight size={13} />
        </button>
      </div>

      <ul className="space-y-2">
        {visibleExams.length === 0 && (
          <li className="rounded-xl bg-slate-50 px-3.5 py-4 text-center text-sm text-slate-500">
            Không có bài thi sắp diễn ra.
          </li>
        )}
        {visibleExams.map((exam) => (
          <li
            key={exam.id}
            onClick={() => navigate('/student/exams')}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-sm transition-colors hover:border-blue-200 hover:bg-blue-50/40"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  exam.status === 'soon' ? 'bg-emerald-500' : 'bg-blue-500'
                }`}
              />
              <span className="truncate font-semibold text-slate-800">{exam.title}</span>
            </div>
            <span className="shrink-0 text-xs font-medium text-slate-500">
              {exam.date} • {exam.time}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
