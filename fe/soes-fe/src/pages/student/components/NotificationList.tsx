import { Bell } from 'lucide-react'
import type { NotificationDotColor, NotificationItem } from '../types/dashboard.types'

const DOT_COLOR: Record<NotificationDotColor, string> = {
  green: 'bg-emerald-500',
  yellow: 'bg-amber-400',
  red: 'bg-rose-500',
}

interface NotificationListProps {
  notifications: NotificationItem[]
}

export default function NotificationList({ notifications }: NotificationListProps) {
  return (
    <div className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Bell size={16} className="text-blue-600" />
        Thông báo mới
      </h3>

      <ul className="space-y-2.5">
        {notifications.length === 0 && (
          <li className="rounded-xl bg-slate-50 px-3.5 py-3 text-sm text-slate-500">
            Không có thông báo mới.
          </li>
        )}
        {notifications.map((notif) => (
          <li
            key={notif.id}
            className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-700"
          >
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT_COLOR[notif.dot]}`} />
            <span className="leading-relaxed">{notif.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
