import { ArrowRight, Bell } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { NotificationDotColor, NotificationItem } from '../types/dashboard.types'

const DOT_COLOR: Record<NotificationDotColor, string> = {
  green: 'bg-blue-600',
  yellow: 'bg-slate-300',
  red: 'bg-rose-500',
}

interface NotificationListProps {
  notifications: NotificationItem[]
}

export default function NotificationList({ notifications }: NotificationListProps) {
  const navigate = useNavigate()
  const visibleNotifications = notifications.slice(0, 5)

  return (
    <div className="flex flex-1 flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Bell size={16} className="text-blue-600" />
          Thông báo mới
        </h3>
        <button
          type="button"
          onClick={() => navigate('/student/notifications')}
          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700"
        >
          <span>Xem tất cả</span>
          <ArrowRight size={13} />
        </button>
      </div>

      <ul className="space-y-2">
        {visibleNotifications.length === 0 && (
          <li className="rounded-xl bg-slate-50 px-3.5 py-4 text-center text-sm text-slate-500">
            Không có thông báo mới.
          </li>
        )}
        {visibleNotifications.map((notif) => (
          <li
            key={notif.id}
            onClick={() => navigate('/student/notifications')}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 transition-colors hover:border-blue-200 hover:bg-blue-50/40 ${
              notif.isRead === false
                ? 'border-blue-100 bg-blue-50/30'
                : 'border-slate-100 bg-slate-50/60'
            }`}
          >
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT_COLOR[notif.dot]}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-slate-800">{notif.message}</p>
                {notif.createdAt && (
                  <span className="shrink-0 text-[11px] font-medium text-slate-400">
                    {notif.createdAt}
                  </span>
                )}
              </div>
              {notif.content && (
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{notif.content}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
