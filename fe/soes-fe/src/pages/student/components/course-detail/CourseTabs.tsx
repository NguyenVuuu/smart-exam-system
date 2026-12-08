export type CourseTab = 'timeline' | 'materials' | 'members' | 'scores'

interface CourseTabsProps {
  activeTab: CourseTab
  onTabChange: (tab: CourseTab) => void
}

const TABS: { key: CourseTab; label: string }[] = [
  { key: 'timeline', label: 'Bài đăng' },
  { key: 'materials', label: 'Tài liệu' },
  { key: 'members', label: 'Thành viên' },
  { key: 'scores', label: 'Điểm' },
]

export default function CourseTabs({ activeTab, onTabChange }: CourseTabsProps) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {TABS.map((tab) => (
        <button
          type="button"
          key={tab.key}
          onClick={() => onTabChange(tab.key)}
          className={`-mb-px shrink-0 cursor-pointer border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === tab.key
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
