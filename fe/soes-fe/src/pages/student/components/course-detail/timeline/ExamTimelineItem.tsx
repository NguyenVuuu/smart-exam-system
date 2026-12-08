import { ClipboardList } from 'lucide-react'
import type { ExamTimelineItem as ExamTimelineItemType } from '../../../types/course-detail.types'

interface ExamTimelineItemProps {
  item: ExamTimelineItemType
  onClick: (id: string) => void
}

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${date} ${time}`
}

export default function ExamTimelineItem({ item, onClick }: ExamTimelineItemProps) {
  return (
    <div
      onClick={() => onClick(item.id)}
      className="flex cursor-pointer gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition-all hover:border-blue-200 hover:shadow-md"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50">
        <ClipboardList size={18} className="text-orange-500" />
      </div>

      <div className="min-w-0 flex-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-orange-600">
          Bài thi
        </span>
        <h3 className="mt-0.5 mb-2 line-clamp-2 text-sm font-bold leading-snug text-slate-900">
          {item.title}
        </h3>

        <div className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-slate-500 sm:grid-cols-2">
          <div>
            <span className="text-gray-400">Tác giả: </span>
            <span>{item.authorName}</span>
          </div>
          <div>
            <span className="text-gray-400">Thời lượng: </span>
            <span>{item.durationMinutes} phút</span>
          </div>
          <div>
            <span className="text-gray-400">Bắt đầu: </span>
            <span>{formatDateTime(item.startTime)}</span>
          </div>
          <div>
            <span className="text-gray-400">Kết thúc: </span>
            <span>{formatDateTime(item.endTime)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
