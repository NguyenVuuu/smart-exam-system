import { FileText, Paperclip } from 'lucide-react'
import type { PostTimelineItem as PostTimelineItemType } from '../../../types/course-detail.types'

interface PostTimelineItemProps {
  item: PostTimelineItemType
  onClick: (id: string) => void
}

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60_000)
  const hours = Math.floor(diff / 3_600_000)
  const days = Math.floor(diff / 86_400_000)

  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  if (hours < 24) return `${hours} giờ trước`
  if (days < 7) return `${days} ngày trước`

  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export default function PostTimelineItem({ item, onClick }: PostTimelineItemProps) {
  return (
    <div
      onClick={() => onClick(item.id)}
      className="flex cursor-pointer gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition-all hover:border-blue-200 hover:shadow-md sm:p-5"
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
        <FileText size={18} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
              Bài đăng
            </span>
            <h3 className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-slate-900">
              {item.title}
            </h3>
          </div>
          {item.edited && (
            <span className="mt-0.5 shrink-0 text-xs text-slate-400">Đã chỉnh sửa</span>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>{item.authorName}</span>
          <span className="text-gray-300">·</span>
          <span>{formatRelativeTime(item.publishedAt)}</span>
          {item.hasAttachment && (
            <>
              <span className="text-gray-300">·</span>
              <span className="flex items-center gap-1">
                <Paperclip size={11} />
                Có đính kèm
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
