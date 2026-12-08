import { CalendarClock, Clock, FileCheck, ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'

export type ExamDetailTab = 'sessions' | 'overview' | 'submissions' | 'proctoring'

const detailTabs: Array<{
  id: ExamDetailTab
  label: string
  icon: ReactNode
}> = [
  { id: 'sessions', label: 'Ca thi / Lớp áp dụng', icon: <CalendarClock size={18} /> },
  { id: 'proctoring', label: 'Nhật ký vi phạm & Bằng chứng', icon: <ShieldAlert size={18} /> },
  { id: 'submissions', label: 'Bài nộp & Kết quả', icon: <FileCheck size={18} /> },
  { id: 'overview', label: 'Tổng quan cài đặt', icon: <Clock size={18} /> },
]

export function ExamDetailTabs({
  activeTab,
  onChange,
}: {
  activeTab: ExamDetailTab
  onChange: (tab: ExamDetailTab) => void
}) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto whitespace-nowrap border-b border-gray-200/80 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {detailTabs.map((tab) => (
        <button
          type="button"
          key={tab.id}
          onClick={() => onChange(tab.id)}
          className={`flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all sm:px-5 ${
            activeTab === tab.id
              ? 'border-blue-600 font-bold text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          {tab.icon}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  )
}
