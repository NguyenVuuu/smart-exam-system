import { BookOpen, ClipboardList, FileText, GraduationCap, Users } from 'lucide-react'
import type { ReactNode } from 'react'

export type CourseTab = 'timeline' | 'exams' | 'materials' | 'members' | 'scores'

interface CourseTabsProps {
  activeTab: CourseTab
  onTabChange: (tab: CourseTab) => void
}

const TABS: { key: CourseTab; label: string; icon: ReactNode }[] = [
  { key: 'timeline', label: 'Bài đăng', icon: <BookOpen size={16} /> },
  { key: 'exams', label: 'Bài thi', icon: <ClipboardList size={16} /> },
  { key: 'materials', label: 'Tài liệu', icon: <FileText size={16} /> },
  { key: 'members', label: 'Thành viên', icon: <Users size={16} /> },
  { key: 'scores', label: 'Điểm', icon: <GraduationCap size={16} /> },
]

export default function CourseTabs({ activeTab, onTabChange }: CourseTabsProps) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {TABS.map((tab) => (
        <button
          type="button"
          key={tab.key}
          onClick={() => onTabChange(tab.key)}
          className={`-mb-px inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === tab.key
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
          }`}
        >
          {tab.icon}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  )
}
