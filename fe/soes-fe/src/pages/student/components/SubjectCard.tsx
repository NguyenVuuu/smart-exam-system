import { ArrowRight, BookOpen, ClipboardList, User } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { SubjectCard as SubjectCardType } from '../types/subjects.types'

interface SubjectCardProps {
  subject: SubjectCardType
}

export default function SubjectCard({ subject }: SubjectCardProps) {
  const navigate = useNavigate()

  function handleNavigate() {
    navigate(`/student/course-offerings/${subject.courseOfferingId}`)
  }

  return (
    <div
      onClick={handleNavigate}
      className="group flex cursor-pointer flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
    >
      <div className="flex-1">
        <span className="mb-2 inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-600">
          {subject.subjectCode}
        </span>
        <h3 className="line-clamp-2 text-base font-bold leading-snug text-slate-900">
          {subject.subjectName}
        </h3>
        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
          <User size={13} className="shrink-0 text-slate-400" />
          <span className="truncate">{subject.teacherName}</span>
        </div>
      </div>

      <div className="flex items-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <BookOpen size={13} className="text-slate-400" />
          <span>{subject.postCount} bài đăng</span>
        </div>
        <div className="flex items-center gap-1.5">
          <ClipboardList size={13} className="text-slate-400" />
          <span>{subject.examCount} bài thi</span>
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          handleNavigate()
        }}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-50 py-2 text-xs font-semibold text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white cursor-pointer"
      >
        <span>Vào môn học</span>
        <ArrowRight size={13} />
      </button>
    </div>
  )
}
