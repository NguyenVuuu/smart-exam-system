import { BookOpen, User } from 'lucide-react'
import type { CourseHeader as CourseHeaderType } from '../../types/course-detail.types'

interface CourseHeaderProps {
  data: CourseHeaderType
}

export default function CourseHeader({ data }: CourseHeaderProps) {
  return (
    <div className="mb-5 rounded-2xl border border-slate-200/80 bg-white px-5 py-5 shadow-xs sm:px-6">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
          <BookOpen size={22} />
        </div>
        <div className="min-w-0 flex-1">
          <span className="mb-1.5 inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-600">
            {data.subjectCode}
          </span>
          <h1 className="mb-2 text-lg font-bold leading-snug text-slate-900 sm:text-xl">
            {data.subjectName}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 sm:text-sm">
            <div className="flex items-center gap-1.5">
              <User size={14} className="shrink-0 text-slate-400" />
              <span>{data.teacherName}</span>
            </div>
            <span className="hidden text-slate-300 sm:inline">|</span>
            <span className="font-medium text-slate-600">{data.courseCode}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
