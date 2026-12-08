import { RotateCcw, Search, X } from 'lucide-react'
import type { SemesterOption } from '../types/subjects.types'

interface SubjectsToolbarProps {
  keyword: string
  onKeywordChange: (v: string) => void
  semesterOptions: SemesterOption[]
  selectedSemesterId: string | null
  onSemesterChange: (id: string) => void
}

export default function SubjectsToolbar({
  keyword,
  onKeywordChange,
  semesterOptions,
  selectedSemesterId,
  onSemesterChange,
}: SubjectsToolbarProps) {
  const handleReset = () => {
    onKeywordChange('')
    if (semesterOptions.length > 0) {
      onSemesterChange(semesterOptions[0].id)
    }
  }

  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
      {/* Search */}
      <div className="relative w-full flex-1">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
          placeholder="Tìm kiếm môn học..."
          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15"
        />
        {keyword && (
          <button
            type="button"
            onClick={() => onKeywordChange('')}
            aria-label="Xóa từ khóa"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center">
        {/* Semester filter */}
        {semesterOptions.length > 0 && (
          <select
            value={selectedSemesterId ?? ''}
            onChange={(e) => onSemesterChange(e.target.value)}
            className="h-10 w-full shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15 sm:w-auto"
          >
            {semesterOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}{s.isCurrent ? ' (Hiện tại)' : ''}
              </option>
            ))}
          </select>
        )}

        {/* Reset Button */}
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-50 sm:w-auto"
          title="Làm mới tìm kiếm và lọc"
        >
          <RotateCcw size={13} /> Làm mới
        </button>
      </div>
    </div>
  )
}
