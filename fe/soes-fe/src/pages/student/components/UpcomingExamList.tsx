import { Calendar } from 'lucide-react'
import type { UpcomingExam } from '../types/dashboard.types'

interface UpcomingExamListProps {
  exams: UpcomingExam[]
}

export default function UpcomingExamList({ exams }: UpcomingExamListProps) {
  return (
    <div className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Calendar size={16} className="text-blue-600" />
        Bài thi sắp diễn ra
      </h3>

      <ul className="space-y-2.5">
        {exams.length === 0 && (
          <li className="rounded-xl bg-slate-50 px-3.5 py-3 text-sm text-slate-500">
            Không có bài thi sắp diễn ra.
          </li>
        )}
        {exams.map((exam) => (
          <li
            key={exam.id}
            className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-700"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                exam.status === 'soon' ? 'bg-emerald-500' : 'bg-blue-500'
              }`}
            />
            <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
              {exam.title}
            </span>
            <span className="shrink-0 text-xs text-slate-500">
              {exam.date} • {exam.time}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
